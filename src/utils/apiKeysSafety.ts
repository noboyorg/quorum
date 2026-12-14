export type BackendHealthStatus = 'checking' | 'online' | 'offline';

export const BACKEND_OFFLINE_WARNING_MESSAGE =
  'Live backend not connected — Save & Test and Production trading require your deployed QUORUM backend. Do not paste a Production Kalshi private key (.pem) here until the backend is live.';

export const PRODUCTION_REAL_FUNDS_BADGE = 'REAL FUNDS — PRODUCTION';

export interface BackendHealthCheckResult {
  online: boolean;
  reason: string;
}

/**
 * Validates GET /api/health responses strictly so static/snapshot hosts that
 * return an HTML fallback page with HTTP 200 are still detected as offline.
 */
export function evaluateBackendHealthResponse(params: {
  ok: boolean;
  status: number;
  contentType?: string | null;
  payload?: unknown;
}): BackendHealthCheckResult {
  if (!params.ok || params.status < 200 || params.status >= 300) {
    return {
      online: false,
      reason: `HTTP ${params.status || 0}`,
    };
  }
  const ct = String(params.contentType || '').toLowerCase();
  if (ct && !ct.includes('application/json') && !ct.includes('+json')) {
    return {
      online: false,
      reason: 'Non-JSON static host response',
    };
  }
  if (
    !params.payload ||
    typeof params.payload !== 'object' ||
    (params.payload as { ok?: unknown }).ok !== true
  ) {
    return {
      online: false,
      reason: 'Invalid health payload',
    };
  }
  return {
    online: true,
    reason: 'Backend healthy',
  };
}

export interface ApiKeysSafetyLockState {
  isBackendOffline: boolean;
  isCheckingBackend: boolean;
  disableSaveAndTest: boolean;
  disableProductionPemControls: boolean;
  disableProductionSwitch: boolean;
  canInspectDemoAndPaper: boolean;
  canArmLiveTrading: boolean;
  showRealFundsBadge: boolean;
}

export function deriveApiKeysSafetyLockState(params: {
  backendStatus: BackendHealthStatus;
  kalshiConnected: boolean;
  kalshiVerified: boolean;
  kalshiEnv: string;
}): ApiKeysSafetyLockState {
  const isBackendOffline = params.backendStatus === 'offline';
  const isCheckingBackend = params.backendStatus === 'checking';
  const isVerifiedLive = params.kalshiConnected || params.kalshiVerified;

  return {
    isBackendOffline,
    isCheckingBackend,
    disableSaveAndTest: isBackendOffline,
    disableProductionPemControls: isBackendOffline,
    disableProductionSwitch: isBackendOffline,
    canInspectDemoAndPaper: true,
    canArmLiveTrading: !isBackendOffline && isVerifiedLive,
    showRealFundsBadge: params.kalshiEnv === 'prod',
  };
}

export interface OfflineBannerMotionTransition {
  type: 'spring' | 'tween';
  stiffness?: number;
  damping?: number;
  mass?: number;
  duration?: number;
  opacity?: {
    duration: number;
    ease?: 'easeOut' | 'easeInOut';
  };
}

export interface OfflineBannerMotionConfig {
  initial: { opacity: number; y: number; scale: number };
  animate: { opacity: number; y: number; scale: number };
  exit: {
    opacity: number;
    y: number;
    scale: number;
    transition?: {
      type: 'tween';
      duration: number;
      ease?: [number, number, number, number];
    };
  };
  transition: OfflineBannerMotionTransition;
}

/**
 * GPU-composited Framer Motion spring entrance/exit config for the API Keys
 * offline-backend amber warning banner. Respects prefers-reduced-motion.
 */
export function buildOfflineBannerMotionConfig(
  prefersReducedMotion: boolean
): OfflineBannerMotionConfig {
  if (prefersReducedMotion) {
    return {
      initial: { opacity: 0, y: 0, scale: 1 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0, y: 0, scale: 1, transition: { type: 'tween', duration: 0.1 } },
      transition: { type: 'tween', duration: 0.12 },
    };
  }
  return {
    initial: { opacity: 0, y: -22, scale: 0.95 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: {
      opacity: 0,
      y: -10,
      scale: 0.985,
      transition: { type: 'tween', duration: 0.16, ease: [0.4, 0, 1, 1] },
    },
    transition: {
      type: 'spring',
      stiffness: 680,
      damping: 16,
      mass: 0.65,
      opacity: { duration: 0.16, ease: 'easeOut' },
    },
  };
}

export function resolveBlankOptionalKeysStatus(params: {
  section: 'universal' | 'dedicated';
  hasAnyKeyInput: boolean;
  backendOffline: boolean;
}): {
  shouldSkipServerWrite: boolean;
  bannerMessage: string;
} {
  if (!params.hasAnyKeyInput) {
    if (params.section === 'universal') {
      return {
        shouldSkipServerWrite: true,
        bannerMessage:
          'Optional AI keys left blank — Council cleanly falls back to Local Rule-Based Engine ($0.00).',
      };
    }
    return {
      shouldSkipServerWrite: true,
      bannerMessage:
        'Optional per-agent keys left blank — all agents fall back cleanly to Universal Key or Local Rule-Based Engine ($0.00).',
    };
  }
  if (params.backendOffline) {
    return {
      shouldSkipServerWrite: true,
      bannerMessage:
        'Live backend not connected — optional AI keys were not sent; Council continues on Local Rule-Based Engine ($0.00).',
    };
  }
  return {
    shouldSkipServerWrite: false,
    bannerMessage: '',
  };
}
