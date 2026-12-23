import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Key,
  Lock,
  Plug,
  Radio,
  RefreshCw,
  Server,
  Shield,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import {
  appendDeliberationToVoteStream,
  buildCouncilConfidenceSnapshot,
  buildCouncilHudLatencySnapshot,
  COUNCIL_MODEL_OPTIONS,
  COUNCIL_PERSONA_IDS,
  CouncilDeliberationResult,
  CouncilHudSortMode,
  CouncilHudStatusFilterState,
  CouncilHudViewLayout,
  CouncilModelId,
  CouncilVoteStreamEntry,
  createInitialCouncilVoteStream,
  createInitialPersonaRequestCounts,
  DEFAULT_COUNCIL_HUD_STATUS_FILTER,
  DEFAULT_PERSONA_MODEL_ROUTING,
  DIMENSION_OF_INTELLIGENCE_MATRIX,
  evaluateCouncilDeliberation,
  filterCouncilHudPersonas,
  getCouncilHudSortModeLabel,
  getCouncilModelRealtimeLatency,
  getCouncilModelShortName,
  getNextCouncilHudSortMode,
  groupCouncilHudPersonasByModel,
  KryptAppConfig,
  resolveCouncilModelCostProfile,
  resolveCouncilPersonaPillFilterMotionProps,
  SimulationState,
  SortedCouncilHudPersonaItem,
  sortCouncilHudPersonas,
  stepCouncilVoteStream,
  stepPersonaRequestCounts,
  toggleCouncilHudFilterStatus,
  toggleCouncilHudViewLayout,
  triggerCouncilLatencyJsonDownload,
  DEFAULT_ARCHIVE_KALSHI_KEY_ID,
  maskApiKeyPreview,
} from '../../simulation/engine';
import { CouncilModelActivityD3Chart } from '../CouncilModelActivityD3Chart';
import { CouncilLatencyHeatmapD3Chart } from '../CouncilLatencyHeatmapD3Chart';
import { LiveAgentChatConsole } from '../LiveAgentChatConsole';
import { useSaaS } from '../../context/SaaSContext';
import { DataSourceVerificationBanner, useTelemetry } from '../../context/TelemetryContext';
import { kryptSecureFetch, setServerKalshiEnv, useAsyncAction } from '../../lib/botctlClient';
import { usePersistentDraft } from '../../lib/usePersistentDraft';
import { mapErrorToHumanMessage } from '../../lib/errorMapper';
import { emitGlobalToast } from '../ToastProvider';
import { OtpVerificationModal } from '../OtpVerificationModal';
import { ArmLiveConfirmModal } from '../TradeSafetyModals';
import {
  formatHonestModelLabel,
  getRealAgentAccuracyPct,
} from '../../utils/telemetryHelpers';
import {
  BACKEND_OFFLINE_WARNING_MESSAGE,
  BackendHealthStatus,
  PRODUCTION_REAL_FUNDS_BADGE,
  buildOfflineBannerMotionConfig,
  deriveApiKeysSafetyLockState,
  evaluateBackendHealthResponse,
  resolveBlankOptionalKeysStatus,
} from '../../utils/apiKeysSafety';
import {
  buildFlatGridCardVariants,
  buildFlatGridContainerVariants,
  buildFlatGridTransitionSignature,
  resolveFlatGridCardStaggerDelay,
} from '../../utils/personaCardStaggerMotion';
import {
  DEFAULT_DEMO_CERT_DAYS_REMAINING,
  KALSHI_CERT_STORAGE_KEY,
  KalshiCertExpirySource,
  addDaysToUtcDateString,
  evaluateKalshiCertExpiry,
  extractCertExpiryFromPem,
  inspectPemCertificateExpiry,
} from '../../utils/kalshiCertExpiry';
import {
  KalshiCertExpiryHeaderBadge,
  KalshiCertExpiryMonitorPanel,
} from '../KalshiCertExpiryNotice';
import { ApiKeyPresetManager } from '../ApiKeyPresetManager';
import {
  type KalshiDemoProxyCheckResponse,
  KalshiDemoProxyTestCard,
} from '../KalshiDemoProxyTestCard';
import { type ApiKeyPreset, sanitizeMaskedKeyIdLabel } from '../../utils/apiKeyPresets';
import {
  type KalshiProxyLatencyEvaluation,
  evaluateKalshiProxyLatency,
} from '../../utils/kalshiProxyLatency';

interface ApiKeysViewProps {
  simState: SimulationState;
  config: KryptAppConfig;
  onUpdateConfig: (updater: (prev: KryptAppConfig) => KryptAppConfig) => void;
  onUpdateSimState: (updater: (prev: SimulationState) => SimulationState) => void;
}

const PERSONA_COLORS: Record<string, string> = {
  DOUBT: '#94A3B8',
  PANIC: '#FB7185',
  GREED: '#34D399',
  FOMO: '#F472B6',
  'THE QUANT': '#60A5FA',
  RISK: '#FBBF24',
  'CHAIR MOGGY': '#00F59B',
};

const DEFAULT_LOCAL_AI_BASE_URL = 'http://127.0.0.1:11434/v1';
const DEFAULT_LOCAL_AI_MODEL = 'llama3.2:3b';
const SAFE_LOCAL_AI_MODEL_PRESETS = [
  'llama3.2:3b',
  'qwen2.5:7b',
  'deepseek-r1:8b',
  'gemma3:4b',
] as const;
const LOCAL_AI_MODEL_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,79}$/;

function isSafeLocalAiModelName(raw: string): boolean {
  const trimmed = raw.trim();
  if (!LOCAL_AI_MODEL_PATTERN.test(trimmed)) return false;
  if (trimmed.includes('..') || trimmed.includes('//') || trimmed.endsWith('/')) {
    return false;
  }
  return true;
}

function validateClientLoopbackBaseUrl(rawUrl: string): {
  ok: boolean;
  url: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      url: '',
      error: 'Enter a loopback endpoint such as http://127.0.0.1:11434/v1.',
    };
  }
  if (/[\s\\\u0000-\u001F\u007F]/.test(trimmed)) {
    return {
      ok: false,
      url: '',
      error: 'Loopback URL must not contain whitespace, backslashes, or control characters.',
    };
  }
  const explicitPortMatch = /^http:\/\/(?:\[::1\]|127\.0\.0\.1|localhost):([1-9][0-9]{0,4})(\/v1)?\/?$/i.exec(
    trimmed
  );
  if (!explicitPortMatch) {
    return {
      ok: false,
      url: '',
      error:
        'Loopback only: use http://127.0.0.1:<port>/v1, http://localhost:<port>/v1, or http://[::1]:<port>/v1.',
    };
  }
  const rawPort = explicitPortMatch[1];
  const portNum = Number(rawPort);
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
    return {
      ok: false,
      url: '',
      error: 'Loopback URL port must be between 1 and 65535.',
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      url: '',
      error: 'Enter a valid HTTP loopback URL (e.g. http://127.0.0.1:11434/v1).',
    };
  }
  if (parsed.protocol !== 'http:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
    return {
      ok: false,
      url: '',
      error: 'Loopback URL must use http:// with no credentials, query strings, or hash fragments.',
    };
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (cleanPath !== '' && cleanPath !== '/v1') {
    return {
      ok: false,
      url: '',
      error: 'Loopback URL path must be root or lowercase /v1 (OpenAI-compatible endpoint).',
    };
  }
  const normalizedHost =
    parsed.hostname.includes(':') && !parsed.hostname.startsWith('[')
      ? `[${parsed.hostname}]`
      : parsed.hostname;
  return { ok: true, url: `http://${normalizedHost}:${portNum}${cleanPath}` };
}

function getConfidenceColor(scorePct: number): string {
  if (scorePct >= 78) return '#00F59B';
  if (scorePct >= 60) return '#F59E0B';
  return '#FF3B5C';
}

export const ApiKeysView: React.FC<ApiKeysViewProps> = ({
  simState,
  config,
  onUpdateConfig,
  onUpdateSimState,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const {
    kalshiReferralUrl,
    kalshiPromoCode,
    referralAndBillingConfig,
    saveReferralAndBillingConfig,
    claimKalshiReferralBonus,
    isActualOwner,
    serverAuthenticated,
    saveByokKeys,
    revokeStoredByokKeys,
    permissions,
    openPricingModal,
  } = useSaaS();
  const [referralDraft, setReferralDraft] = useState(() => ({
    kalshiPromoCode: referralAndBillingConfig.kalshiPromoCode,
    kalshiReferralUrl: referralAndBillingConfig.kalshiReferralUrl,
    stripeLinkPro: referralAndBillingConfig.stripeLinkPro,
    stripeLinkAutopilot: referralAndBillingConfig.stripeLinkAutopilot,
    stripeLinkLifetime: referralAndBillingConfig.stripeLinkLifetime,
    stripeLinkCredits: referralAndBillingConfig.stripeLinkCredits,
    stripePortalUrl: referralAndBillingConfig.stripePortalUrl,
  }));
  const [referralSaveStatus, setReferralSaveStatus] = useState<string | null>(null);
  const [showVaultOtpModal, setShowVaultOtpModal] = useState<boolean>(false);
  const [vault2faVerified, setVault2faVerified] = useState<boolean>(false);

  useEffect(() => {
    setReferralDraft({
      kalshiPromoCode: referralAndBillingConfig.kalshiPromoCode,
      kalshiReferralUrl: referralAndBillingConfig.kalshiReferralUrl,
      stripeLinkPro: referralAndBillingConfig.stripeLinkPro,
      stripeLinkAutopilot: referralAndBillingConfig.stripeLinkAutopilot,
      stripeLinkLifetime: referralAndBillingConfig.stripeLinkLifetime,
      stripeLinkCredits: referralAndBillingConfig.stripeLinkCredits,
      stripePortalUrl: referralAndBillingConfig.stripePortalUrl,
    });
  }, [referralAndBillingConfig]);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [selectedDimensionId, setSelectedDimensionId] = useState<string | null>(
    'dim-general-intellect'
  );
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalResult, setEvalResult] = useState<CouncilDeliberationResult | null>(null);
  const [requestCounts, setRequestCounts] = useState<Record<string, number>>(() =>
    createInitialPersonaRequestCounts()
  );
  const [liveActivityStream, setLiveActivityStream] = useState<boolean>(true);
  const [voteStreamEntries, setVoteStreamEntries] = useState<CouncilVoteStreamEntry[]>(() =>
    createInitialCouncilVoteStream(config, 14)
  );
  const [voteStreamRunning, setVoteStreamRunning] = useState<boolean>(true);
  const [voteFilter, setVoteFilter] = useState<'ALL' | 'YES' | 'NO'>('ALL');
  const [personaStreamFilter, setPersonaStreamFilter] = useState<string>('ALL');
  const [autoScrollStream, setAutoScrollStream] = useState<boolean>(true);
  const voteStreamContainerRef = useRef<HTMLDivElement | null>(null);

  const activeModel: CouncilModelId = config.activeCouncilModel || 'ensemble-frontier';

  const topRecentMarket = simState.recentEvals?.[0];
  const confidenceSnapshot = useMemo(
    () =>
      buildCouncilConfidenceSnapshot(config, {
        ticker: topRecentMarket?.ticker,
        price: topRecentMarket?.price,
        edge: topRecentMarket?.edge,
      }),
    [
      config,
      topRecentMarket?.ticker,
      topRecentMarket?.price,
      topRecentMarket?.edge,
    ]
  );

  const personaConfidenceById = useMemo(() => {
    const map = new Map<string, (typeof confidenceSnapshot.personas)[number]>();
    for (const p of confidenceSnapshot.personas) {
      map.set(p.personaId, p);
    }
    return map;
  }, [confidenceSnapshot]);

  const hudLatencyTick = useMemo(
    () =>
      (voteStreamEntries[voteStreamEntries.length - 1]?.seq ?? 0) +
      Math.floor((requestCounts['THE QUANT'] ?? 482) / 3),
    [voteStreamEntries, requestCounts]
  );

  const [hoveredPersonaId, setHoveredPersonaId] = useState<string | null>(null);
  const [compareFleetLatency, setCompareFleetLatency] = useState<boolean>(false);
  const [exportedLatencyFile, setExportedLatencyFile] = useState<string | null>(null);
  const [personaStatusFilter, setPersonaStatusFilter] =
    useState<CouncilHudStatusFilterState>(() => DEFAULT_COUNCIL_HUD_STATUS_FILTER);
  const [personaRoutingLayout, setPersonaRoutingLayout] =
    useState<CouncilHudViewLayout>('flat');
  const [personaRoutingSortMode, setPersonaRoutingSortMode] =
    useState<CouncilHudSortMode>('rank');

  const hudLatency = useMemo(
    () => buildCouncilHudLatencySnapshot(config, hudLatencyTick),
    [config, hudLatencyTick]
  );

  const filteredPersonaRouting = useMemo(() => {
    const sorted = sortCouncilHudPersonas(hudLatency, personaRoutingSortMode, config);
    const ordered =
      personaRoutingSortMode === 'rank'
        ? COUNCIL_PERSONA_IDS.map((id) => sorted.find((s) => s.personaId === id)!)
        : sorted;
    return filterCouncilHudPersonas(ordered, personaStatusFilter);
  }, [hudLatency, config, personaStatusFilter, personaRoutingSortMode]);

  const groupedPersonaRouting = useMemo(
    () =>
      groupCouncilHudPersonasByModel(
        filteredPersonaRouting.visiblePersonas,
        personaRoutingSortMode
      ),
    [filteredPersonaRouting.visiblePersonas, personaRoutingSortMode]
  );

  useEffect(() => {
    if (!liveActivityStream) return;
    let tick = 1;
    const id = window.setInterval(() => {
      tick += 1;
      setRequestCounts((prev) => stepPersonaRequestCounts(prev, config, tick));
    }, 1400);
    return () => window.clearInterval(id);
  }, [liveActivityStream, config]);

  // Real-time scrolling log stream for individual persona model YES/NO vote decisions
  useEffect(() => {
    if (!voteStreamRunning) return;
    let stepTick = 1;
    const id = window.setInterval(() => {
      stepTick += 1;
      setVoteStreamEntries((prev) =>
        stepCouncilVoteStream(prev, config, stepTick, {
          ticker: topRecentMarket?.ticker,
          price: topRecentMarket?.price,
          edge: topRecentMarket?.edge,
        })
      );
    }, 1250);
    return () => window.clearInterval(id);
  }, [
    voteStreamRunning,
    config,
    topRecentMarket?.ticker,
    topRecentMarket?.price,
    topRecentMarket?.edge,
  ]);

  // Keep scrolling log feed pinned to newest decision at bottom when autoScrollStream is enabled
  useEffect(() => {
    if (!autoScrollStream || !voteStreamContainerRef.current) return;
    const el = voteStreamContainerRef.current;
    el.scrollTop = el.scrollHeight;
  }, [voteStreamEntries, autoScrollStream, voteFilter, personaStreamFilter]);

  const filteredVoteStreamEntries = useMemo(() => {
    return voteStreamEntries.filter((entry) => {
      if (voteFilter !== 'ALL' && entry.vote !== voteFilter) return false;
      if (personaStreamFilter !== 'ALL' && entry.personaId !== personaStreamFilter) {
        return false;
      }
      return true;
    });
  }, [voteStreamEntries, voteFilter, personaStreamFilter]);

  const voteStreamSummary = useMemo(() => {
    const total = voteStreamEntries.length;
    const yesCount = voteStreamEntries.filter((e) => e.vote === 'YES').length;
    const noCount = total - yesCount;
    const yesPct = total > 0 ? Math.round((yesCount / total) * 100) : 0;
    const avgLatencyMs =
      total > 0
        ? Math.round(
            voteStreamEntries.reduce((acc, e) => acc + e.latencyMs, 0) / total
          )
        : 0;
    return { total, yesCount, noCount, yesPct, avgLatencyMs };
  }, [voteStreamEntries]);

  const handleStepVoteStreamOnce = () => {
    setVoteStreamEntries((prev) =>
      stepCouncilVoteStream(prev, config, Date.now() % 7, {
        ticker: topRecentMarket?.ticker,
        price: topRecentMarket?.price,
        edge: topRecentMarket?.edge,
      })
    );
  };

  const handleTriggerActivityBurst = () => {
    setRequestCounts((prev) =>
      stepPersonaRequestCounts(prev, config, Date.now() % 100, 18)
    );
  };

  // Server-side Vault State (strictly masked previews from GET /api/keys/status)
  // Non-secret draft fields persist across navigation in sessionStorage; secret keys stay in memory only.
  const [apiKeysNonSecretDraft, updateApiKeysNonSecretDraft] = usePersistentDraft(
    'api-keys-non-secret-draft',
    {
      kalshiKeyIdInput: maskApiKeyPreview(DEFAULT_ARCHIVE_KALSHI_KEY_ID),
      botctlApiUrlInput: 'http://127.0.0.1:8742',
    }
  );
  const kalshiKeyIdInput = apiKeysNonSecretDraft.kalshiKeyIdInput;
  const setKalshiKeyIdInput = (val: string) =>
    updateApiKeysNonSecretDraft((prev) => ({ ...prev, kalshiKeyIdInput: val }));
  const [kalshiKeyIdMasked, setKalshiKeyIdMasked] = useState<string>(
    maskApiKeyPreview(DEFAULT_ARCHIVE_KALSHI_KEY_ID)
  );
  const telemetry = useTelemetry();
  const [kalshiLiveBalanceUsd, setKalshiLiveBalanceUsd] = useState<number | null>(null);
  const [kalshiConnected, setKalshiConnected] = useState<boolean>(false);
  const kalshiSettledTradesCount = telemetry.settledTotalTrades;
  const kalshiTotalPnlUsd = telemetry.settledRealizedPnlUsd;
  const [kalshiStatusBanner, setKalshiStatusBanner] = useState<string>(
    'Not Verified — Click Save & Test to authenticate with Kalshi Trade API v2'
  );

  // Section 2: General / Universal Master API Key State (secrets kept in memory only, never persisted to web storage)
  const [openRouterKeyInput, setOpenRouterKeyInput] = useState<string>('');
  const [openRouterKeyMasked, setOpenRouterKeyMasked] = useState<string>('Unconfigured');
  const [geminiKeyInput, setGeminiKeyInput] = useState<string>('');
  const [geminiKeyMasked, setGeminiKeyMasked] = useState<string>('Unconfigured');
  const [botctlTokenInput, setBotctlTokenInput] = useState<string>('quorum-...d3a1');
  const [botctlTokenMasked, setBotctlTokenMasked] = useState<string>('quorum-...d3a1');
  const botctlApiUrlInput = apiKeysNonSecretDraft.botctlApiUrlInput;
  const setBotctlApiUrlInput = (val: string) =>
    updateApiKeysNonSecretDraft((prev) => ({ ...prev, botctlApiUrlInput: val }));
  const [universalStatusBanner, setUniversalStatusBanner] = useState<string | null>(
    'Panel Status: BotCtl Token Preview (quorum-...d3a1) · Ready for OpenRouter / Gemini Master Key'
  );

  // Section 3: Dedicated AI Bot Override Keys State (secrets kept in memory only)
  const [anthropicKeyInput, setAnthropicKeyInput] = useState<string>('');
  const [anthropicKeyMasked, setAnthropicKeyMasked] = useState<string>('Unconfigured');
  const [deepseekKeyInput, setDeepseekKeyInput] = useState<string>('');
  const [deepseekKeyMasked, setDeepseekKeyMasked] = useState<string>('Unconfigured');
  const [openaiKeyInput, setOpenaiKeyInput] = useState<string>('');
  const [openaiKeyMasked, setOpenaiKeyMasked] = useState<string>('Unconfigured');
  const [kalshiPemInput, setKalshiPemInput] = useState<string>('');
  const [kalshiCertExpiryState, setKalshiCertExpiryState] = useState<{
    expiresAt: string | null;
    source: KalshiCertExpirySource;
  }>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(KALSHI_CERT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            expiresAt?: string | null;
            source?: KalshiCertExpirySource;
          };
          if (parsed && typeof parsed === 'object' && 'expiresAt' in parsed) {
            return {
              expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : null,
              source: parsed.source || 'operator_schedule',
            };
          }
        }
      }
    } catch {
      // Fallback to default schedule if storage is unavailable
    }
    return {
      expiresAt: addDaysToUtcDateString(DEFAULT_DEMO_CERT_DAYS_REMAINING),
      source: 'default_schedule',
    };
  });
  const [certClockNow, setCertClockNow] = useState<number>(() => Date.now());
  const certExpiryPanelRef = useRef<HTMLDivElement | null>(null);
  const certExpiryDateInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setCertClockNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const persistCertExpiryState = useCallback(
    (next: { expiresAt: string | null; source: KalshiCertExpirySource }) => {
      setKalshiCertExpiryState(next);
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(KALSHI_CERT_STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Ignore storage quota errors
      }
    },
    []
  );

  const kalshiCertExpiryEval = useMemo(
    () =>
      evaluateKalshiCertExpiry({
        expiresAt: kalshiCertExpiryState.expiresAt,
        now: new Date(certClockNow),
      }),
    [kalshiCertExpiryState.expiresAt, certClockNow]
  );

  const handleChangeCertExpiryDate = useCallback(
    (nextDateStr: string) => {
      const cleaned = nextDateStr.trim();
      persistCertExpiryState({
        expiresAt: cleaned || null,
        source: 'operator_schedule',
      });
    },
    [persistCertExpiryState]
  );

  const handleMarkCertRotated90d = useCallback(() => {
    const nextDate = addDaysToUtcDateString(90);
    persistCertExpiryState({
      expiresAt: nextDate,
      source: 'operator_schedule',
    });
    emitGlobalToast({
      kind: 'success',
      title: 'RSA-PSS Certificate Rotated',
      message: `Certificate expiry updated to ${nextDate} (+90 days). 7-day pre-expiration alert armed.`,
    });
  }, [persistCertExpiryState]);

  const handleClearCertExpiryDate = useCallback(() => {
    persistCertExpiryState({
      expiresAt: null,
      source: 'operator_schedule',
    });
  }, [persistCertExpiryState]);

  const handleFocusCertExpiryPanel = useCallback(() => {
    certExpiryPanelRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
    window.setTimeout(() => {
      certExpiryDateInputRef.current?.focus();
    }, prefersReducedMotion ? 0 : 220);
  }, [prefersReducedMotion]);

  const [dedicatedStatusBanner, setDedicatedStatusBanner] = useState<string | null>(null);
  const [localAiBaseUrl, setLocalAiBaseUrl] = useState<string>(DEFAULT_LOCAL_AI_BASE_URL);
  const [localAiModel, setLocalAiModel] = useState<string>(DEFAULT_LOCAL_AI_MODEL);
  const [localAiPresets, setLocalAiPresets] = useState<string[]>(() => [
    ...SAFE_LOCAL_AI_MODEL_PRESETS,
  ]);
  const [localAiStatus, setLocalAiStatus] = useState<'offline' | 'testing' | 'connected' | 'error'>(
    'offline'
  );
  const [localAiDetectedModels, setLocalAiDetectedModels] = useState<string[]>([]);
  const [localAiFeedback, setLocalAiFeedback] = useState<{
    kind: 'info' | 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [localAiSaving, setLocalAiSaving] = useState<boolean>(false);
  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus>('checking');
  const [backendHealthReason, setBackendHealthReason] = useState<string>('Checking /api/health…');
  const [checkingBackend, setCheckingBackend] = useState<boolean>(false);

  const checkBackendHealth = useCallback(async (signal?: AbortSignal) => {
    setCheckingBackend(true);
    try {
      const res = await fetch('/api/health', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal,
      });
      const contentType = res.headers.get('content-type');
      const payload = await res.json().catch(() => null);
      const evaluation = evaluateBackendHealthResponse({
        ok: res.ok,
        status: res.status,
        contentType,
        payload,
      });
      if (signal?.aborted) return;
      setBackendHealth(evaluation.online ? 'online' : 'offline');
      setBackendHealthReason(evaluation.reason);
    } catch {
      if (signal?.aborted) return;
      setBackendHealth('offline');
      setBackendHealthReason('Backend unreachable');
    } finally {
      if (!signal?.aborted) {
        setCheckingBackend(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void checkBackendHealth(controller.signal);
    return () => {
      controller.abort();
    };
  }, [checkBackendHealth]);

  const safetyLock = useMemo(
    () =>
      deriveApiKeysSafetyLockState({
        backendStatus: backendHealth,
        kalshiConnected,
        kalshiVerified: telemetry.kalshiVerified,
        kalshiEnv: config.kalshiEnv,
      }),
    [backendHealth, kalshiConnected, telemetry.kalshiVerified, config.kalshiEnv]
  );

  const offlineBannerMotion = useMemo(
    () => buildOfflineBannerMotionConfig(prefersReducedMotion),
    [prefersReducedMotion]
  );

  const hasConfiguredExternalAiKeys =
    openRouterKeyMasked !== 'Unconfigured' ||
    geminiKeyMasked !== 'Unconfigured' ||
    anthropicKeyMasked !== 'Unconfigured' ||
    deepseekKeyMasked !== 'Unconfigured' ||
    openaiKeyMasked !== 'Unconfigured';

  const hasUnsavedSecretKeysInMemory = Boolean(
    kalshiPemInput.trim() ||
      openRouterKeyInput.trim() ||
      geminiKeyInput.trim() ||
      anthropicKeyInput.trim() ||
      deepseekKeyInput.trim() ||
      openaiKeyInput.trim()
  );
  const [agentRoutingList, setAgentRoutingList] = useState<
    Array<{
      botDisplayName: string;
      keySource: string;
      activeEnvKeyName: string;
      providerName: string;
      keyMasked: string;
      keyConfigured: boolean;
    }>
  >([]);
  const [copiedEnvSnippet, setCopiedEnvSnippet] = useState<boolean>(false);

  const applyServerVaultStatus = (data: any) => {
    if (!data) return;
    if (data.kalshi) {
      if (data.kalshi.keyIdMasked) {
        setKalshiKeyIdMasked(data.kalshi.keyIdMasked);
        setKalshiKeyIdInput(data.kalshi.keyIdMasked);
      }
      if (typeof data.kalshi.liveBalanceUsd === 'number') {
        setKalshiLiveBalanceUsd(data.kalshi.liveBalanceUsd);
      }
      if (data.kalshi.connected === true) {
        setKalshiConnected(true);
        const envLabel = data.kalshi.kalshiEnv === 'demo' ? 'KALSHI DEMO' : 'KALSHI LIVE';
        const balNum = typeof data.kalshi.liveBalanceUsd === 'number' ? data.kalshi.liveBalanceUsd : 0;
        setKalshiStatusBanner(`CONNECTED (${envLabel}) — Balance: $${balNum.toFixed(2)}`);
      } else if (data.kalshi.pemConfigured === false) {
        setKalshiConnected(false);
        setKalshiStatusBanner('NOT CONNECTED — Server private key (.pem) not configured');
      }
      if (typeof data.kalshi.certExpiresAt === 'string' && data.kalshi.certExpiresAt.trim()) {
        const srvSource: KalshiCertExpirySource =
          data.kalshi.certExpirySource === 'pem_x509' ? 'pem_x509' : 'server_vault';
        persistCertExpiryState({
          expiresAt: data.kalshi.certExpiresAt.trim(),
          source: srvSource,
        });
      } else if (data.kalshi.certExpiryStatus === 'rsa_key_no_expiry') {
        setKalshiCertExpiryState((prev) =>
          prev.source === 'operator_schedule'
            ? prev
            : { expiresAt: null, source: 'rsa_key_no_expiry' }
        );
      }
    }
    if (data.universal) {
      if (data.universal.openRouterKeyMasked) {
        setOpenRouterKeyMasked(data.universal.openRouterKeyMasked);
      }
      if (data.universal.geminiKeyMasked) {
        setGeminiKeyMasked(data.universal.geminiKeyMasked);
      }
      if (data.universal.botctlTokenMasked) {
        setBotctlTokenMasked(data.universal.botctlTokenMasked);
        setBotctlTokenInput(data.universal.botctlTokenMasked);
      }
      if (data.universal.botctlApiUrl) {
        setBotctlApiUrlInput(
          String(data.universal.botctlApiUrl).replace(':8787', ':8742')
        );
      }
    }
    if (data.dedicated) {
      if (data.dedicated.anthropicKeyMasked) {
        setAnthropicKeyMasked(data.dedicated.anthropicKeyMasked);
      }
      if (data.dedicated.deepseekKeyMasked) {
        setDeepseekKeyMasked(data.dedicated.deepseekKeyMasked);
      }
      if (data.dedicated.openaiKeyMasked) {
        setOpenaiKeyMasked(data.dedicated.openaiKeyMasked);
      }
    }
    if (Array.isArray(data.agentRouting)) {
      setAgentRoutingList(data.agentRouting);
    }
  };

  useEffect(() => {
    if (!serverAuthenticated) return;
    let mounted = true;
    kryptSecureFetch('/api/keys/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!mounted || !data) return;
        applyServerVaultStatus(data);
      })
      .catch(() => {
        // Keep default masked previews if offline
      });
    return () => {
      mounted = false;
    };
  }, [serverAuthenticated]);

  const {
    execute: handleSaveAndTestKalshiKey,
    isSubmitting: kalshiTesting,
  } = useAsyncAction(async () => {
    if (safetyLock.disableSaveAndTest) {
      setKalshiConnected(false);
      setKalshiStatusBanner('BACKEND OFFLINE — Deploy your QUORUM backend before saving or testing Kalshi keys');
      emitGlobalToast({
        kind: 'warning',
        title: 'Live Backend Required',
        message: BACKEND_OFFLINE_WARNING_MESSAGE,
      });
      return;
    }
    if (!permissions.canConnectByokKeys) {
      openPricingModal(
        'Connecting personal BYOK Kalshi API keys requires Quant ($99/mo) or Desk ($299/mo).'
      );
      return;
    }
    const trimmedKeyId = kalshiKeyIdInput.trim();
    const trimmedPem = kalshiPemInput.trim();
    const isMaskedExisting = trimmedKeyId.includes('...') && kalshiKeyIdMasked.includes('...');
    if (!trimmedKeyId) {
      const msg = 'Please enter a valid Kalshi Access Key ID before testing the connection.';
      setKalshiConnected(false);
      setKalshiStatusBanner(`VALIDATION ERROR — ${msg}`);
      setVerifyMsg(msg);
      emitGlobalToast({
        kind: 'warning',
        title: 'Kalshi Key Required',
        message: msg,
      });
      return;
    }
    if (
      !isMaskedExisting &&
      (trimmedKeyId.length < 8 || /[\s<>'"`]/.test(trimmedKeyId) || !/^[A-Za-z0-9_-]+$/.test(trimmedKeyId))
    ) {
      const msg =
        'Malformed Kalshi Key ID. Key IDs must be at least 8 alphanumeric/UUID characters with no spaces or symbols.';
      setKalshiConnected(false);
      setKalshiStatusBanner(`INVALID KEY FORMAT — ${msg}`);
      setVerifyMsg(msg);
      emitGlobalToast({
        kind: 'warning',
        title: 'Invalid Kalshi Key Format',
        message: msg,
      });
      return;
    }
    try {
      void saveByokKeys({ kalshiKeyId: trimmedKeyId });
      const targetEnv = config.kalshiEnv === 'demo' ? 'demo' : 'prod';
      const res = await kryptSecureFetch('/api/keys/kalshi', {
        method: 'POST',
        body: JSON.stringify({
          kalshiKeyId: trimmedKeyId,
          kalshiEnv: targetEnv,
          ...(trimmedPem ? { kalshiPrivateKeyPem: trimmedPem } : {}),
          ...(kalshiCertExpiryState.expiresAt
            ? { kalshiCertExpiresAt: kalshiCertExpiryState.expiresAt }
            : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (trimmedPem) {
        setKalshiPemInput('');
      }
      if (data.keyIdMasked) {
        setKalshiKeyIdMasked(data.keyIdMasked);
        setKalshiKeyIdInput(data.keyIdMasked);
      }
      if (data.vaultStatus) {
        applyServerVaultStatus(data.vaultStatus);
      }
      if (res.ok && data.ok === true && data.connected === true) {
        const bal = typeof data.liveBalanceUsd === 'number' ? data.liveBalanceUsd : 0;
        const envLabel = (data.kalshiEnv || targetEnv) === 'demo' ? 'KALSHI DEMO' : 'KALSHI LIVE';
        setKalshiConnected(true);
        setKalshiLiveBalanceUsd(bal);
        setKalshiStatusBanner(`CONNECTED (${envLabel}) — Live Balance: $${bal.toFixed(2)}`);
        setVerifyMsg(`HTTP 200 Verified via Kalshi Trade API v2 (${envLabel})`);
        onUpdateSimState((prev) => ({
          ...prev,
          apiOk: true,
        }));
        emitGlobalToast({
          kind: 'success',
          title: `Kalshi ${envLabel} Connected`,
          message: `Verified key (${data.keyIdMasked || kalshiKeyIdMasked}) · Live balance $${bal.toFixed(2)}.`,
        });
      } else {
        setKalshiConnected(false);
        const statusCode = data?.statusCode || res.status;
        const rawErr =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error.trim()
            : `Kalshi rejected credentials (HTTP ${statusCode})`;
        setKalshiStatusBanner(`NOT CONNECTED (HTTP ${statusCode}) — ${rawErr}`);
        setVerifyMsg(`Auth Failed (HTTP ${statusCode}): ${rawErr}`);
        onUpdateSimState((prev) => ({
          ...prev,
          apiOk: false,
        }));
        emitGlobalToast({
          kind: 'error',
          title: `Kalshi Auth Failed (HTTP ${statusCode})`,
          message: rawErr,
        });
      }
    } catch (err) {
      setKalshiConnected(false);
      const mappedErr = mapErrorToHumanMessage(err);
      setKalshiStatusBanner(`NOT CONNECTED — ${mappedErr.message}`);
      setVerifyMsg(`Connection Error: ${mappedErr.message}`);
      onUpdateSimState((prev) => ({
        ...prev,
        apiOk: false,
      }));
      emitGlobalToast({
        kind: 'error',
        title: 'Kalshi Verification Failed',
        message: mappedErr.message,
      });
    }
  });

  const {
    execute: handleSaveAndTestUniversalKeys,
    isSubmitting: universalTesting,
  } = useAsyncAction(async () => {
    const cleanOpenRouter = openRouterKeyInput.trim();
    const cleanGemini = geminiKeyInput.trim();
    const blankCheck = resolveBlankOptionalKeysStatus({
      section: 'universal',
      hasAnyKeyInput: Boolean(cleanOpenRouter || cleanGemini),
      backendOffline: safetyLock.isBackendOffline,
    });
    if (blankCheck.shouldSkipServerWrite) {
      setUniversalStatusBanner(blankCheck.bannerMessage);
      emitGlobalToast({
        kind: 'info',
        title: 'Local Council Engine Active',
        message: blankCheck.bannerMessage,
      });
      return;
    }
    try {
      if (cleanOpenRouter || cleanGemini) {
        void saveByokKeys({
          openRouterKey: cleanOpenRouter || undefined,
          geminiKey: cleanGemini || undefined,
        });
      }
      const res = await kryptSecureFetch('/api/keys/universal', {
        method: 'POST',
        body: JSON.stringify({
          openRouterApiKey: cleanOpenRouter || undefined,
          geminiApiKey: cleanGemini || undefined,
          botctlApiToken: botctlTokenInput.trim() || undefined,
          botctlApiUrl: botctlApiUrlInput.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        if (data.vaultStatus) {
          applyServerVaultStatus(data.vaultStatus);
        }
        setUniversalStatusBanner(
          data.statusText ||
            'CONNECTED — Universal AI + Search Grounding + BotCtl Saved (chmod 600)'
        );
        setOpenRouterKeyInput('');
        setGeminiKeyInput('');
        emitGlobalToast({
          kind: 'success',
          title: 'Universal Keys Saved',
          message: 'Encrypted Universal AI + Search Grounding + BotCtl keys stored (chmod 600).',
        });
      } else {
        setUniversalStatusBanner(
          'Optional external keys not verified — Council continues on Local Rule-Based Engine ($0.00).'
        );
      }
    } catch {
      setUniversalStatusBanner(
        'Optional external keys unavailable offline — Council cleanly using Local Rule-Based Engine ($0.00).'
      );
    }
  });

  const {
    execute: handleSaveAndTestDedicatedKeys,
    isSubmitting: dedicatedTesting,
  } = useAsyncAction(async () => {
    const cleanAnthropic = anthropicKeyInput.trim();
    const cleanDeepseek = deepseekKeyInput.trim();
    const cleanOpenai = openaiKeyInput.trim();
    const blankCheck = resolveBlankOptionalKeysStatus({
      section: 'dedicated',
      hasAnyKeyInput: Boolean(cleanAnthropic || cleanDeepseek || cleanOpenai),
      backendOffline: safetyLock.isBackendOffline,
    });
    if (blankCheck.shouldSkipServerWrite) {
      setDedicatedStatusBanner(blankCheck.bannerMessage);
      emitGlobalToast({
        kind: 'info',
        title: 'Local Council Fallback Active',
        message: blankCheck.bannerMessage,
      });
      return;
    }
    try {
      void saveByokKeys({
        anthropicKey: cleanAnthropic || undefined,
        deepseekKey: cleanDeepseek || undefined,
        openaiKey: cleanOpenai || undefined,
      });
      const res = await kryptSecureFetch('/api/keys/dedicated', {
        method: 'POST',
        body: JSON.stringify({
          anthropicApiKey: cleanAnthropic || undefined,
          deepseekApiKey: cleanDeepseek || undefined,
          openaiApiKey: cleanOpenai || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        if (data.vaultStatus) {
          applyServerVaultStatus(data.vaultStatus);
        }
        setDedicatedStatusBanner(
          data.statusText ||
            'CONNECTED — Dedicated Per-Agent Override Keys Saved to server-managed secret store'
        );
        setAnthropicKeyInput('');
        setDeepseekKeyInput('');
        setOpenaiKeyInput('');
        emitGlobalToast({
          kind: 'success',
          title: 'Dedicated Override Keys Saved',
          message: 'Per-agent override keys saved to server vault.',
        });
      } else {
        setDedicatedStatusBanner(
          'Optional per-agent keys not verified — agents cleanly fall back to Local Rule-Based Engine ($0.00).'
        );
      }
    } catch {
      setDedicatedStatusBanner(
        'Optional per-agent keys unavailable offline — agents cleanly fall back to Local Rule-Based Engine ($0.00).'
      );
    }
  });

  const applyLocalAiStatusPayload = useCallback(
    (data: Record<string, unknown>, hydrateFields: boolean) => {
      const probeObj =
        data.probe && typeof data.probe === 'object'
          ? (data.probe as Record<string, unknown>)
          : null;
      const configuredBaseUrl =
        typeof data.baseUrl === 'string'
          ? data.baseUrl
          : typeof data.LOCAL_OLLAMA_BASE_URL === 'string'
            ? data.LOCAL_OLLAMA_BASE_URL
            : typeof probeObj?.baseUrl === 'string'
              ? probeObj.baseUrl
              : null;
      const configuredModel =
        typeof data.model === 'string'
          ? data.model
          : typeof data.LOCAL_OLLAMA_MODEL === 'string'
            ? data.LOCAL_OLLAMA_MODEL
            : null;

      if (hydrateFields) {
        if (configuredBaseUrl) {
          const check = validateClientLoopbackBaseUrl(configuredBaseUrl);
          if (check.ok) {
            setLocalAiBaseUrl(check.url);
          }
        }
        if (configuredModel && isSafeLocalAiModelName(configuredModel)) {
          setLocalAiModel(configuredModel.trim());
        }
      }

      if (Array.isArray(data.presets)) {
        const safePresets = data.presets.filter(
          (item): item is string =>
            typeof item === 'string' && isSafeLocalAiModelName(item)
        );
        if (safePresets.length > 0) {
          setLocalAiPresets(safePresets.map((p) => p.trim()));
        }
      }

      const modelsRaw = Array.isArray(data.models)
        ? data.models
        : Array.isArray(probeObj?.models)
          ? probeObj.models
          : [];
      const models = modelsRaw
        .filter(
          (m): m is string => typeof m === 'string' && isSafeLocalAiModelName(m)
        )
        .map((m) => m.trim());

      const reachable =
        typeof data.reachable === 'boolean'
          ? data.reachable
          : typeof probeObj?.reachable === 'boolean'
            ? probeObj.reachable
            : data.ok === true && probeObj === null;

      const probeError =
        typeof data.error === 'string' && data.error.trim()
          ? data.error.trim()
          : typeof probeObj?.error === 'string' && probeObj.error.trim()
            ? probeObj.error.trim()
            : null;

      setLocalAiDetectedModels(models);

      if (reachable) {
        setLocalAiStatus('connected');
        return { status: 'connected' as const, modelsCount: models.length, error: null };
      }
      if (probeError && /invalid|ssrf|loopback|rejected|forbidden|unauthor/i.test(probeError)) {
        setLocalAiStatus('error');
        return { status: 'error' as const, modelsCount: 0, error: probeError };
      }
      setLocalAiStatus('offline');
      return { status: 'offline' as const, modelsCount: 0, error: probeError };
    },
    []
  );

  useEffect(() => {
    if (!serverAuthenticated || backendHealth !== 'online') return;
    const controller = new AbortController();
    let active = true;
    kryptSecureFetch('/api/keys/local-ai/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const ct = res.headers.get('content-type') || '';
        if (!ct.toLowerCase().includes('application/json')) return;
        const data = await res.json().catch(() => null);
        if (!active || !data || typeof data !== 'object') return;
        applyLocalAiStatusPayload(data as Record<string, unknown>, true);
      })
      .catch(() => {
        // Keep honest OFFLINE state when backend or local engine is unreachable
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [serverAuthenticated, backendHealth, applyLocalAiStatusPayload]);

  const handleTestLocalEngine = useCallback(async () => {
    setLocalAiStatus('testing');
    setLocalAiFeedback(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await kryptSecureFetch('/api/keys/local-ai/status', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        setLocalAiDetectedModels([]);
        setLocalAiStatus('offline');
        setLocalAiFeedback({
          kind: 'warning',
          message:
            'Offline — backend status endpoint is unavailable in this preview. Run locally or on your self-hosted VM to connect to Ollama or LM Studio.',
        });
        return;
      }
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok || !data) {
        setLocalAiDetectedModels([]);
        if (res.status === 401 || res.status === 403) {
          setLocalAiStatus('error');
          setLocalAiFeedback({
            kind: 'error',
            message:
              typeof data?.error === 'string' && data.error.trim()
                ? data.error.trim()
                : 'Authentication required to inspect local AI engine status.',
          });
        } else if (
          res.status === 404 ||
          res.status === 502 ||
          res.status === 503 ||
          res.status === 504
        ) {
          setLocalAiStatus('offline');
          setLocalAiFeedback({
            kind: 'warning',
            message:
              'Offline — local AI status endpoint is unreachable in this environment.',
          });
        } else {
          setLocalAiStatus('error');
          setLocalAiFeedback({
            kind: 'error',
            message:
              typeof data?.error === 'string' && data.error.trim()
                ? data.error.trim()
                : `Local engine check returned HTTP ${res.status}.`,
          });
        }
        return;
      }

      const result = applyLocalAiStatusPayload(data, false);
      if (result.status === 'connected') {
        const label = `${result.modelsCount} ${result.modelsCount === 1 ? 'model' : 'models'}`;
        setLocalAiFeedback({
          kind: 'success',
          message:
            result.modelsCount > 0
              ? `Connected to loopback engine (${label} detected). Click a model chip below to select it.`
              : 'Connected to loopback engine, but no local models were reported by /models yet.',
        });
      } else if (result.status === 'error') {
        setLocalAiFeedback({
          kind: 'error',
          message: result.error || 'Local engine returned a configuration error.',
        });
      } else {
        setLocalAiFeedback({
          kind: 'warning',
          message:
            result.error ||
            'Offline — no Ollama or LM Studio server responded on loopback (127.0.0.1).',
        });
      }
    } catch {
      setLocalAiDetectedModels([]);
      setLocalAiStatus('offline');
      setLocalAiFeedback({
        kind: 'warning',
        message:
          'Offline — backend or loopback server unreachable (expected on cloud previews like Cloud Run).',
      });
    } finally {
      window.clearTimeout(timeoutId);
    }
  }, [applyLocalAiStatusPayload]);

  const handleSaveLocalEngine = useCallback(async () => {
    const urlCheck = validateClientLoopbackBaseUrl(localAiBaseUrl);
    if (!urlCheck.ok) {
      const errMsg = urlCheck.error || 'Enter a valid HTTP loopback URL.';
      setLocalAiStatus('error');
      setLocalAiFeedback({ kind: 'error', message: errMsg });
      emitGlobalToast({
        kind: 'warning',
        title: 'Invalid Loopback URL',
        message: errMsg,
      });
      return;
    }
    const trimmedModel = localAiModel.trim();
    if (!isSafeLocalAiModelName(trimmedModel)) {
      const msg =
        'Model name must be 1–80 characters using letters, digits, dots, underscores, colons, slashes, or hyphens.';
      setLocalAiStatus('error');
      setLocalAiFeedback({ kind: 'error', message: msg });
      emitGlobalToast({
        kind: 'warning',
        title: 'Invalid Local Model Name',
        message: msg,
      });
      return;
    }

    setLocalAiSaving(true);
    setLocalAiFeedback(null);
    try {
      const res = await kryptSecureFetch('/api/keys/local-ai', {
        method: 'POST',
        body: JSON.stringify({
          baseUrl: urlCheck.url,
          model: trimmedModel,
        }),
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        const msg =
          'Backend unavailable in this preview — run locally or on your self-hosted VM to save loopback engine settings.';
        setLocalAiFeedback({ kind: 'warning', message: msg });
        emitGlobalToast({
          kind: 'warning',
          title: 'Local Engine Save Unavailable',
          message: msg,
        });
        return;
      }
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (res.ok && data?.ok === true) {
        const savedUrl =
          typeof data.baseUrl === 'string' && data.baseUrl.trim()
            ? data.baseUrl.trim()
            : urlCheck.url;
        const savedModel =
          typeof data.model === 'string' && data.model.trim()
            ? data.model.trim()
            : trimmedModel;
        setLocalAiBaseUrl(savedUrl);
        setLocalAiModel(savedModel);
        const msg = `Saved loopback target (${savedUrl} · ${savedModel}). Click "Test Local Engine" to verify reachability.`;
        setLocalAiFeedback({ kind: 'success', message: msg });
        emitGlobalToast({
          kind: 'success',
          title: 'Local AI Engine Saved',
          message: `${savedModel} → ${savedUrl} ($0 API cost).`,
        });
      } else if (res.status === 401 || res.status === 403) {
        const msg =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error.trim()
            : 'Owner sign-in is required to save local AI engine settings.';
        setLocalAiFeedback({ kind: 'error', message: msg });
        emitGlobalToast({
          kind: 'warning',
          title: 'Owner Authorization Required',
          message: msg,
        });
      } else {
        const msg =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error.trim()
            : `Could not save local AI engine settings (HTTP ${res.status}).`;
        setLocalAiFeedback({ kind: 'error', message: msg });
        emitGlobalToast({
          kind: 'error',
          title: 'Save Local Engine Failed',
          message: msg,
        });
      }
    } catch {
      const msg =
        'Backend unreachable — local AI settings were not saved. Run locally or on your self-hosted VM.';
      setLocalAiFeedback({ kind: 'warning', message: msg });
      emitGlobalToast({
        kind: 'warning',
        title: 'Local Engine Save Offline',
        message: msg,
      });
    } finally {
      setLocalAiSaving(false);
    }
  }, [localAiBaseUrl, localAiModel]);

  const handleVerifyConnection = () => {
    void handleSaveAndTestKalshiKey();
  };

  const handleSelectActiveModel = (newModelId: CouncilModelId, rowId?: string) => {
    if (rowId) {
      setSelectedDimensionId(rowId);
    } else {
      const matchingRow = DIMENSION_OF_INTELLIGENCE_MATRIX.find(
        (r) => r.targetModelId === newModelId
      );
      setSelectedDimensionId(matchingRow ? matchingRow.id : null);
    }

    onUpdateConfig((prev) => {
      const nextWeights = { ...prev.councilWeights };
      for (const persona of COUNCIL_PERSONA_IDS) {
        const current = nextWeights[persona] || {
          weight: 1.0,
          threshold: 60,
          enabled: true,
          modelId: DEFAULT_PERSONA_MODEL_ROUTING[persona] || 'claude-opus-5.5',
        };
        nextWeights[persona] = {
          ...current,
          modelId:
            newModelId === 'ensemble-frontier'
              ? DEFAULT_PERSONA_MODEL_ROUTING[persona] || 'claude-opus-5.5'
              : newModelId,
        };
      }
      return {
        ...prev,
        activeCouncilModel: newModelId,
        councilWeights: nextWeights,
      };
    });
  };

  const handleOverridePersonaModel = (personaId: string, modelId: CouncilModelId) => {
    onUpdateConfig((prev) => ({
      ...prev,
      councilWeights: {
        ...prev.councilWeights,
        [personaId]: {
          ...(prev.councilWeights[personaId] || {
            weight: 1.0,
            threshold: 60,
            enabled: true,
            modelId: DEFAULT_PERSONA_MODEL_ROUTING[personaId] || 'claude-opus-5.5',
          }),
          modelId,
        },
      },
    }));
  };

  const handleTestCouncilDeliberation = async () => {
    setEvalLoading(true);
    setRequestCounts((prev) =>
      stepPersonaRequestCounts(prev, config, Date.now() % 100, 8)
    );
    const topEval = simState.recentEvals?.[0];
    const marketTicker = topEval?.ticker || 'KXBTC15M';
    const askPriceCents = topEval?.price || 64;
    const fairProbPct = Number((askPriceCents + (topEval?.edge ?? 8.5) + 0.7).toFixed(1));
    const question = `${marketTicker} · 15-Minute Crypto Strike @ ${askPriceCents}¢ YES`;

    try {
      const res = await kryptSecureFetch('/api/council/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          marketTicker,
          question,
          askPriceCents,
          fairProbPct,
          activeCouncilModel: activeModel,
          councilWeights: config.councilWeights,
        }),
      });
      if (res.ok) {
        const data: CouncilDeliberationResult = await res.json();
        setEvalResult(data);
        setVoteStreamEntries((prev) => appendDeliberationToVoteStream(prev, data));
        setEvalLoading(false);
        return;
      }
    } catch {
      /* fallback to deterministic local deliberation if offline */
    }

    const fallback = evaluateCouncilDeliberation({
      marketTicker,
      question,
      askPriceCents,
      fairProbPct,
      activeCouncilModel: activeModel,
      councilWeights: config.councilWeights,
    });
    setEvalResult(fallback);
    setVoteStreamEntries((prev) => appendDeliberationToVoteStream(prev, fallback));
    setEvalLoading(false);
  };

  const [armLiveModalOpen, setArmLiveModalOpen] = useState(false);
  const canArmLiveTrading = safetyLock.canArmLiveTrading;

  const handleApplyApiKeyPreset = useCallback(
    (preset: ApiKeyPreset) => {
      const safeMaskedLabel = sanitizeMaskedKeyIdLabel(preset.maskedKeyIdLabel);
      if (safeMaskedLabel !== 'Unconfigured') {
        setKalshiKeyIdMasked(safeMaskedLabel);
        setKalshiKeyIdInput(safeMaskedLabel);
      }
      if (preset.referralCode) {
        setReferralDraft((prev) => ({
          ...prev,
          kalshiPromoCode: preset.referralCode,
        }));
      }

      if (preset.kalshiEnv === 'prod') {
        if (safetyLock.disableProductionSwitch) {
          emitGlobalToast({
            kind: 'warning',
            title: `Preset "${preset.name}" Loaded (Prod Locked Offline)`,
            message:
              'Masked Key ID and referral code applied. Kalshi Production stays locked until the live backend is online.',
          });
          return;
        }
        onUpdateConfig((prev) => ({
          ...prev,
          kalshiEnv: 'prod',
          executionMode: 'paper',
        }));
        if (serverAuthenticated) {
          void setServerKalshiEnv('prod');
        }
        emitGlobalToast({
          kind: 'success',
          title: `Preset "${preset.name}" Loaded`,
          message:
            'Switched to Kalshi Production metadata with Paper safety lock intact. Private keys remain server-side.',
        });
        return;
      }

      onUpdateConfig((prev) => ({
        ...prev,
        kalshiEnv: preset.kalshiEnv,
        executionMode: 'paper',
      }));
      if (preset.kalshiEnv === 'demo' && serverAuthenticated && !safetyLock.isBackendOffline) {
        void setServerKalshiEnv('demo');
      }
      emitGlobalToast({
        kind: 'success',
        title: `Preset "${preset.name}" Loaded`,
        message: `Applied ${preset.kalshiEnv.toUpperCase()} environment (${safeMaskedLabel}) · Ref ${preset.referralCode || 'none'}.`,
      });
    },
    [
      onUpdateConfig,
      safetyLock.disableProductionSwitch,
      safetyLock.isBackendOffline,
      serverAuthenticated,
    ]
  );

  const [proxyLatencyAlert, setProxyLatencyAlert] =
    useState<KalshiProxyLatencyEvaluation | null>(null);
  const [proxyLatencyBannerDismissed, setProxyLatencyBannerDismissed] =
    useState<boolean>(false);
  const demoProxyTriggerRef = useRef<(() => void) | null>(null);

  const handleDemoProxyCheckResult = useCallback(
    (result: KalshiDemoProxyCheckResponse) => {
      const evaluation = evaluateKalshiProxyLatency({
        latencyMs: result.latencyMs,
        reachable: result.reachable,
        statusCode: result.statusCode,
      });
      if (evaluation.isHighLatency) {
        setProxyLatencyAlert(evaluation);
        setProxyLatencyBannerDismissed(false);
      } else {
        setProxyLatencyAlert(null);
        setProxyLatencyBannerDismissed(false);
      }
    },
    []
  );

  const envLocalCliSnippet = `# Configure these environment variables in your server secret manager:
# 1. General / Universal AI Keys
GEMINI_API_KEY=<YOUR_GEMINI_KEY>
OPENROUTER_API_KEY=<YOUR_OPENROUTER_KEY>

# 2. Dedicated AI Provider Keys (Optional)
ANTHROPIC_API_KEY=<YOUR_CLAUDE_KEY>
DEEPSEEK_API_KEY=<YOUR_DEEPSEEK_KEY>
OPENAI_API_KEY=<YOUR_OPENAI_KEY>

# 3. Server-Side Kalshi & Bot Control Credentials
# Managed strictly via encrypted server secrets (never stored in browser bundles).`;

  return (
    <section
      aria-label="Kalshi API v2 Key Vault, Signing Tester and Council Models"
      data-testid="api-keys-view"
      data-backend-health={backendHealth}
      className="h-full w-full overflow-y-auto p-4 md:p-5 space-y-4"
    >
      <DataSourceVerificationBanner compact />

      <AnimatePresence initial={true}>
        {safetyLock.isBackendOffline && (
          <motion.div
            key="offline-backend-warning-banner"
            role="alert"
            data-testid="offline-backend-warning-banner"
            data-motion-enhanced="framer-motion"
            data-motion-transition={offlineBannerMotion.transition.type}
            data-spring-stiffness={offlineBannerMotion.transition.stiffness}
            data-spring-damping={offlineBannerMotion.transition.damping}
            initial={offlineBannerMotion.initial}
            animate={offlineBannerMotion.animate}
            exit={offlineBannerMotion.exit}
            transition={offlineBannerMotion.transition}
            style={{ willChange: 'transform, opacity' }}
            className="p-3.5 md:p-4 rounded-xl bg-gradient-to-r from-[#450A0A]/90 via-[#451A03]/90 to-[#450A0A]/90 border-2 border-[#F59E0B] shadow-[0_8px_28px_rgba(239,68,68,0.22)] flex flex-wrap items-center justify-between gap-3 font-mono-num text-xs text-[#FEF3C7]"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <motion.span
                aria-hidden="true"
                initial={prefersReducedMotion ? false : { scale: 0.68, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.1 }
                    : { type: 'spring', stiffness: 720, damping: 15, mass: 0.6, delay: 0.02 }
                }
                className="shrink-0 mt-0.5 inline-flex"
              >
                <AlertTriangle className="w-5 h-5 text-[#FBBF24]" />
              </motion.span>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#EF4444]/25 border border-[#EF4444]/70 text-[#FCA5A5] text-[10px] font-bold uppercase tracking-wider">
                    BACKEND OFFLINE · SAFETY LOCK ENGAGED
                  </span>
                  <span className="text-[10px] text-[#FDE68A]/85">
                    GET /api/health → {backendHealthReason}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#FEF3C7] font-semibold">
                  {BACKEND_OFFLINE_WARNING_MESSAGE}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="apikeys-recheck-backend-btn"
              disabled={checkingBackend}
              onClick={() => void checkBackendHealth()}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F59E0B]/20 hover:bg-[#F59E0B]/30 border border-[#F59E0B]/70 text-[#FDE68A] text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingBackend ? 'animate-spin' : ''}`} />
              <span>{checkingBackend ? 'Checking…' : 'Re-check Backend'}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {proxyLatencyAlert?.isHighLatency && !proxyLatencyBannerDismissed && (
          <motion.div
            key="kalshi-proxy-high-latency-banner"
            role="alert"
            data-testid="kalshi-proxy-high-latency-banner"
            data-latency-severity={proxyLatencyAlert.severity}
            initial={offlineBannerMotion.initial}
            animate={offlineBannerMotion.animate}
            exit={offlineBannerMotion.exit}
            transition={offlineBannerMotion.transition}
            style={{ willChange: 'transform, opacity' }}
            className={`p-3.5 md:p-4 rounded-xl border-2 flex flex-wrap items-center justify-between gap-3 font-mono-num text-xs ${
              proxyLatencyAlert.severity === 'severe'
                ? 'bg-gradient-to-r from-[#450A0A]/95 via-[#58111A]/90 to-[#450A0A]/95 border-[#EF4444] text-[#FEE2E2] shadow-[0_8px_28px_rgba(239,68,68,0.25)]'
                : 'bg-gradient-to-r from-[#451A03]/95 via-[#422006]/90 to-[#451A03]/95 border-[#F59E0B] text-[#FEF3C7] shadow-[0_8px_28px_rgba(245,158,11,0.22)]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle
                aria-hidden="true"
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  proxyLatencyAlert.severity === 'severe'
                    ? 'text-[#F87171]'
                    : 'text-[#FBBF24]'
                }`}
              />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${
                      proxyLatencyAlert.severity === 'severe'
                        ? 'bg-[#EF4444]/25 border-[#EF4444]/80 text-[#FCA5A5]'
                        : 'bg-[#F59E0B]/25 border-[#F59E0B]/80 text-[#FDE68A]'
                    }`}
                  >
                    {proxyLatencyAlert.severity === 'severe'
                      ? `SEVERE PROXY LATENCY · ${proxyLatencyAlert.latencyMs}ms`
                      : `HIGH PROXY LATENCY · ${proxyLatencyAlert.latencyMs}ms`}
                  </span>
                  <span className="text-[10px] opacity-90">
                    +{proxyLatencyAlert.excessMs}ms above {proxyLatencyAlert.thresholdMs}ms threshold
                  </span>
                </div>
                <p className="text-xs leading-relaxed font-semibold">
                  {proxyLatencyAlert.message}
                </p>
                <p className="text-[11px] opacity-85">
                  {proxyLatencyAlert.recommendation}
                </p>
              </div>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              <button
                type="button"
                data-testid="kalshi-proxy-latency-retest-btn"
                onClick={() => demoProxyTriggerRef.current?.()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                  proxyLatencyAlert.severity === 'severe'
                    ? 'bg-[#EF4444]/20 hover:bg-[#EF4444]/35 border-[#EF4444]/80 text-[#FEE2E2]'
                    : 'bg-[#F59E0B]/20 hover:bg-[#F59E0B]/35 border-[#F59E0B]/80 text-[#FDE68A]'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Re-Test Proxy</span>
              </button>
              <button
                type="button"
                data-testid="kalshi-proxy-latency-dismiss-btn"
                aria-label="Dismiss high latency warning"
                onClick={() => setProxyLatencyBannerDismissed(true)}
                className="px-2.5 py-1.5 rounded-lg bg-black/25 hover:bg-black/45 border border-white/20 text-white/85 text-[11px] font-bold cursor-pointer transition-colors"
              >
                Dismiss
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Key className="w-5 h-5 text-[#A855F7]" />
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              API Keys & Execution Vault
            </h1>
            <p className="text-xs text-[#A78BFA]">
              Server-managed encrypted secret store. Browser strictly receives masked previews ({kalshiKeyIdMasked}).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <KalshiCertExpiryHeaderBadge
            evaluation={kalshiCertExpiryEval}
            prefersReducedMotion={prefersReducedMotion}
            onFocusPanel={handleFocusCertExpiryPanel}
            onMarkRotated90d={handleMarkCertRotated90d}
          />
          <div
            data-testid="kalshi-connection-status-banner"
            className={`px-3.5 py-1.5 rounded-xl font-mono-num text-xs font-bold flex items-center gap-1.5 border ${
              kalshiConnected
                ? 'bg-[#00F59B]/15 border-[#00F59B] text-[#00F59B]'
                : 'bg-[#FEF3C7] border-[#B45309] text-[#78350F] dark:bg-amber-500/15 dark:border-amber-500/70 dark:text-amber-200'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{kalshiStatusBanner}</span>
          </div>
          {verifyMsg && (
            <div
              data-testid="auth-verified-badge"
              className="px-3 py-1.5 rounded-xl bg-[#120926] border border-[#A855F7]/50 font-mono-num text-[11px] font-bold text-[#E9D5FF] flex items-center gap-1.5"
            >
              <span>{verifyMsg}</span>
            </div>
          )}
          <button
            type="button"
            data-testid="apikeys-verify-2fa-otp-btn"
            onClick={() => setShowVaultOtpModal(true)}
            className="px-3 py-1.5 rounded-xl bg-[#10B981] text-[#04120a] font-mono-num text-xs font-bold cursor-pointer"
          >
            {vault2faVerified ? '✓ 2FA Vault Verified' : 'Verify 6-Digit 2FA Code'}
          </button>
        </div>
      </div>

      {showVaultOtpModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Live API Key and Payout 2FA Verification"
          data-testid="apikeys-otp-modal-backdrop"
          className="fixed inset-0 z-[190] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <OtpVerificationModal
            destination="+1 (415) 555-0132"
            expectedCode="482913"
            showDemoAutofillPill
            onClose={() => setShowVaultOtpModal(false)}
            onResend={() =>
              emitGlobalToast({
                kind: 'info',
                title: 'Code Resent',
                message: 'Sent a fresh 6-digit verification code to +1 (415) 555-0132.',
              })
            }
            onVerified={() => {
              setVault2faVerified(true);
              setShowVaultOtpModal(false);
              emitGlobalToast({
                kind: 'success',
                title: '2FA Vault Unlocked',
                message: 'Live API key & payout confirmation gate verified.',
              });
            }}
          />
        </div>
      )}

      {/* Unsaved Secret Key Memory Warning Banner (never persisted to web storage) */}
      {hasUnsavedSecretKeysInMemory && (
        <div
          role="alert"
          data-testid="unsaved-secret-keys-warning-banner"
          className="p-3 rounded-lg bg-[#FEF3C7] border border-[#B45309] text-xs text-[#78350F] dark:bg-amber-500/15 dark:border-amber-500 dark:text-amber-200 font-mono-num flex items-center justify-between gap-2"
        >
          <span>
            Unsaved API secret key detected in memory. For security, secret keys are never written to browser storage — click Save before navigating away.
          </span>
        </div>
      )}

      {/* Kalshi Affiliate / Referral Banner */}
      <div
        data-testid="apikeys-kalshi-referral-banner"
        className="p-3.5 rounded-xl bg-[#160D2E]/90 border border-[#00F59B]/45 flex flex-wrap items-center justify-between gap-3 font-mono-num text-xs"
      >
        <div>
          <strong className="text-[#00F59B] uppercase">
            Don&apos;t have a Kalshi account yet? (Promo Code: {kalshiPromoCode})
          </strong>
          <span className="text-[#E2E8F0] ml-2">
            Click to automatically copy referral code <strong className="text-[#00F59B]">{kalshiPromoCode}</strong> to your clipboard and open Kalshi sign-up with UTM tracking.
          </span>
        </div>
        <button
          type="button"
          onClick={() => void claimKalshiReferralBonus('api_keys_view')}
          data-testid="apikeys-kalshi-referral-link"
          className="px-3.5 py-1.5 rounded-lg bg-[#00F59B] text-[#04120a] font-bold hover:bg-[#10B981] cursor-pointer"
        >
          Claim Kalshi Referral Bonus →
        </button>
      </div>

      {/* =====================================================================
          SECTION 0: MY KALSHI REFERRAL CODE & STRIPE PAYMENT LINKS MANAGER
         ===================================================================== */}
      {isActualOwner && (
        <div
          data-testid="kalshi-referral-code-manager-card"
          className="krypt-card p-4 md:p-5 space-y-3.5 border border-[#00F59B]/45 bg-[#120926]/90"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#00F59B]">
                0. MY KALSHI REFERRAL CODE &amp; CHECKOUT LINKS (OWNER MONETIZATION VAULT)
              </div>
              <p className="text-[11px] text-[#C4B5FD] mt-0.5">
                Configure your exact Kalshi referral link &amp; promo code (auto-copied to clipboard whenever any user clicks &quot;Claim Kalshi Referral Bonus&quot;) and optional direct Whop or Stripe checkout links.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#00F59B]/15 border border-[#00F59B]/50 font-mono-num text-[10px] font-bold text-[#00F59B]">
              Active Promo Code: {kalshiPromoCode}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 font-mono-num text-xs">
            <div className="md:col-span-4 space-y-1">
              <label
                htmlFor="kalshi-promo-code-input"
                className="text-[11px] font-bold text-[#E9D5FF] block"
              >
                Kalshi Promo / Referral Code
              </label>
              <input
                id="kalshi-promo-code-input"
                data-testid="kalshi-promo-code-input"
                type="text"
                value={referralDraft.kalshiPromoCode}
                onChange={(e) =>
                  setReferralDraft((prev) => ({
                    ...prev,
                    kalshiPromoCode: e.target.value,
                  }))
                }
                placeholder="KRYPTNEGRI"
                className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#00F59B]/50 text-white focus:outline-none focus:border-[#00F59B]"
              />
            </div>

            <div className="md:col-span-8 space-y-1">
              <label
                htmlFor="kalshi-referral-url-input"
                className="text-[11px] font-bold text-[#E9D5FF] block"
              >
                Kalshi Referral Sign-Up Link (KALSHI_REFERRAL_URL)
              </label>
              <input
                id="kalshi-referral-url-input"
                data-testid="kalshi-referral-url-input"
                type="text"
                value={referralDraft.kalshiReferralUrl}
                onChange={(e) =>
                  setReferralDraft((prev) => ({
                    ...prev,
                    kalshiReferralUrl: e.target.value,
                  }))
                }
                placeholder="https://kalshi.com/sign-up/?referral=YOUR_CODE"
                className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#A855F7]/50 text-white focus:outline-none focus:border-[#00F59B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono-num text-xs">
            <div className="space-y-1">
              <label
                htmlFor="stripe-link-pro-input"
                className="text-[10px] font-bold text-[#A78BFA] block"
              >
                Checkout Link (Whop / Stripe) · Pro ($29/mo)
              </label>
              <input
                id="stripe-link-pro-input"
                data-testid="stripe-link-pro-input"
                type="text"
                value={referralDraft.stripeLinkPro}
                onChange={(e) =>
                  setReferralDraft((prev) => ({ ...prev, stripeLinkPro: e.target.value }))
                }
                placeholder="https://buy.stripe.com/... (optional)"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#080512] border border-[#8B5CF6]/40 text-white"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="stripe-link-autopilot-input"
                className="text-[10px] font-bold text-[#A78BFA] block"
              >
                Checkout Link (Whop / Stripe) · Quant ($99/mo)
              </label>
              <input
                id="stripe-link-autopilot-input"
                data-testid="stripe-link-autopilot-input"
                type="text"
                value={referralDraft.stripeLinkAutopilot}
                onChange={(e) =>
                  setReferralDraft((prev) => ({
                    ...prev,
                    stripeLinkAutopilot: e.target.value,
                  }))
                }
                placeholder="https://buy.stripe.com/... (optional)"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#080512] border border-[#8B5CF6]/40 text-white"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="stripe-link-lifetime-input"
                className="text-[10px] font-bold text-[#A78BFA] block"
              >
                Checkout Link (Whop / Stripe) · Desk ($299/mo)
              </label>
              <input
                id="stripe-link-lifetime-input"
                data-testid="stripe-link-lifetime-input"
                type="text"
                value={referralDraft.stripeLinkLifetime}
                onChange={(e) =>
                  setReferralDraft((prev) => ({
                    ...prev,
                    stripeLinkLifetime: e.target.value,
                  }))
                }
                placeholder="https://buy.stripe.com/... (optional)"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#080512] border border-[#8B5CF6]/40 text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="save-kalshi-referral-config-btn"
                onClick={() => {
                  void saveReferralAndBillingConfig(referralDraft).then((r) => {
                    setReferralSaveStatus(r.message);
                  });
                }}
                className="px-4 py-2 rounded-xl bg-[#00F59B] text-[#04120a] font-mono-num text-xs font-bold hover:bg-[#10B981] cursor-pointer"
              >
                💾 Save Referral &amp; Checkout Links
              </button>
              <button
                type="button"
                data-testid="test-kalshi-referral-claim-btn"
                onClick={() => void claimKalshiReferralBonus('owner_test_button')}
                className="px-3.5 py-2 rounded-xl bg-[#A855F7]/20 border border-[#A855F7] text-[#E9D5FF] font-mono-num text-xs font-bold hover:bg-[#A855F7]/35 cursor-pointer"
              >
                📋 Test Copy Code ({referralDraft.kalshiPromoCode || kalshiPromoCode}) &amp; Open Link
              </button>
            </div>
            {referralSaveStatus && (
              <span
                data-testid="kalshi-referral-save-status"
                className="font-mono-num text-[11px] text-[#00F59B] font-bold"
              >
                ✔ {referralSaveStatus}
              </span>
            )}
          </div>
        </div>
      )}

      <ApiKeyPresetManager
        currentKalshiEnv={config.kalshiEnv}
        currentMaskedKeyIdLabel={sanitizeMaskedKeyIdLabel(
          kalshiKeyIdInput || kalshiKeyIdMasked
        )}
        currentReferralCode={referralDraft.kalshiPromoCode || kalshiPromoCode}
        onApplyPreset={handleApplyApiKeyPreset}
      />

      {/* =====================================================================
          SECTION 1: KALSHI TRADING API KEY SECTION (REAL MONEY & PORTFOLIO SYNC)
         ===================================================================== */}
      <div
        data-testid="kalshi-api-key-section"
        className="krypt-card p-4 md:p-5 space-y-4 border border-[#00F59B]/35"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#00F59B]" />
            <div className="text-xs font-bold uppercase tracking-wide text-white">
              1. KALSHI TRADING API KEY SECTION (REAL MONEY & PORTFOLIO SYNC)
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px]">
            <span
              className={`px-2.5 py-0.5 rounded-full border font-bold ${
                kalshiConnected
                  ? 'bg-[#00F59B]/15 border-[#00F59B]/50 text-[#00F59B]'
                  : 'bg-[#FEF3C7] border-[#B45309] text-[#78350F] dark:bg-amber-500/15 dark:border-amber-500/60 dark:text-amber-200'
              }`}
            >
              {kalshiStatusBanner}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#120926] border border-[#A855F7]/40 text-[#E9D5FF]">
              Masked Key ID: <strong>{kalshiKeyIdMasked}</strong> · chmod 600
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left column: Key ID + Server-Managed Private Key Note & Save button (7 cols) */}
          <div className="lg:col-span-7 space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label
                  htmlFor="kalshi-key-id-input"
                  className="text-[#E9D5FF] font-semibold"
                >
                  Kalshi Key ID (KALSHI-ACCESS-KEY)
                </label>
                <span className="font-mono-num text-[10px] text-[#00F59B]">
                  Server-managed encrypted secret store
                </span>
              </div>
              <input
                id="kalshi-key-id-input"
                data-testid="kalshi-key-id-input"
                type="text"
                value={kalshiKeyIdInput}
                onChange={(e) => setKalshiKeyIdInput(e.target.value)}
                placeholder={kalshiKeyIdMasked}
                className="w-full px-3.5 py-2 rounded-xl bg-[#080512] border border-[#A855F7]/50 font-mono-num text-xs text-white focus:outline-none focus:border-[#00F59B]"
              />
              <div className="text-[10px] font-mono-num text-[#A78BFA] mt-1">
                Masked Key ID preview ({kalshiKeyIdMasked}). The browser only ever receives the masked key ID preview.
              </div>
            </div>

            <div
              data-testid="kalshi-private-key-server-note"
              className={`p-3.5 rounded-xl bg-[#080512] border space-y-2 ${
                safetyLock.disableProductionPemControls
                  ? 'border-[#F59E0B]/60 opacity-85'
                  : 'border-[#A855F7]/45'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="kalshi-pem-paste-input"
                  className="text-[#E9D5FF] font-semibold flex items-center gap-1.5"
                >
                  {safetyLock.disableProductionPemControls && (
                    <Lock className="w-3.5 h-3.5 text-[#FBBF24]" />
                  )}
                  <span>Kalshi Private Key (.pem) — Server-Managed Secret</span>
                </label>
                <span
                  data-testid="kalshi-pem-lock-status"
                  className={`font-mono-num text-[10px] font-bold ${
                    safetyLock.disableProductionPemControls
                      ? 'text-[#FBBF24]'
                      : 'text-[#00F59B]'
                  }`}
                >
                  {safetyLock.disableProductionPemControls
                    ? 'LOCKED — Live backend offline (never paste Production .pem here)'
                    : 'Server-managed secret store (memory-only, never stored in browser)'}
                </span>
              </div>
              <textarea
                id="kalshi-pem-paste-input"
                data-testid="kalshi-pem-paste-input"
                rows={3}
                disabled={safetyLock.disableProductionPemControls}
                value={kalshiPemInput}
                onChange={(e) => {
                  const nextPem = e.target.value;
                  setKalshiPemInput(nextPem);
                  const certInspection = inspectPemCertificateExpiry(nextPem);
                  if (certInspection.hasCertificateExpiry && certInspection.expiresAtIso) {
                    persistCertExpiryState({
                      expiresAt: certInspection.expiresAtIso,
                      source: 'pem_x509',
                    });
                  } else if (certInspection.status === 'rsa_key_no_expiry') {
                    const metaExpiry = extractCertExpiryFromPem(nextPem);
                    if (metaExpiry) {
                      persistCertExpiryState({
                        expiresAt: metaExpiry,
                        source: 'pem_x509',
                      });
                    } else {
                      persistCertExpiryState({
                        expiresAt: null,
                        source: 'rsa_key_no_expiry',
                      });
                    }
                  }
                }}
                placeholder={
                  safetyLock.disableProductionPemControls
                    ? 'Disabled while live backend is offline — do not paste a Production Kalshi .pem key until your deployed QUORUM backend is connected.'
                    : 'Optional: Paste RSA Private Key (-----BEGIN PRIVATE KEY-----) to transmit directly to your deployed QUORUM backend vault (never stored in browser storage).'
                }
                className="w-full px-3 py-2 rounded-lg bg-[#120926] border border-[#A855F7]/40 font-mono-num text-[11px] text-white placeholder-[#A78BFA]/70 focus:outline-none focus:border-[#00F59B] disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-[#1C1917] disabled:border-[#F59E0B]/40 resize-y"
              />
              <p className="text-[11px] font-mono-num text-[#C4B5FD] leading-relaxed">
                The private key stays strictly server-side; the browser only receives the masked key ID preview ({kalshiKeyIdMasked}). Never paste your private key in chat or public prompts.
              </p>
            </div>

            <KalshiCertExpiryMonitorPanel
              panelRef={certExpiryPanelRef}
              dateInputRef={certExpiryDateInputRef}
              evaluation={kalshiCertExpiryEval}
              source={kalshiCertExpiryState.source}
              onChangeExpiryDate={handleChangeCertExpiryDate}
              onMarkRotated90d={handleMarkCertRotated90d}
              onClearExpiryDate={handleClearCertExpiryDate}
            />

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="save-test-kalshi-key-btn"
                disabled={kalshiTesting || safetyLock.disableSaveAndTest}
                onClick={handleSaveAndTestKalshiKey}
                title={
                  safetyLock.disableSaveAndTest
                    ? 'Disabled: Live QUORUM backend is not connected'
                    : 'Save and test Kalshi Trade API v2 credentials on your deployed backend'
                }
                className="flex-1 py-2.5 px-4 rounded-xl font-mono-num text-xs font-bold bg-[#00F59B]/20 border border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Plug className="w-4 h-4" />
                <span>
                  {safetyLock.disableSaveAndTest
                    ? 'Save & Test Locked (Backend Offline)'
                    : kalshiTesting
                      ? 'Verifying Kalshi Trade API v2...'
                      : 'Save & Test Kalshi Trade API v2'}
                </span>
              </button>

              <button
                type="button"
                data-testid="test-kalshi-signature-btn"
                disabled={kalshiTesting || safetyLock.disableSaveAndTest}
                onClick={handleVerifyConnection}
                className="py-2.5 px-3.5 rounded-xl font-mono-num text-xs font-bold bg-[#A855F7]/20 border border-[#A855F7] text-[#E9D5FF] hover:bg-[#A855F7]/35 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Re-Test Auth
              </button>
            </div>
          </div>

          {/* Right column: Environment + Execution Mode + Live Balance Readout (5 cols) */}
          <div className="lg:col-span-5 space-y-3 flex flex-col justify-between p-3.5 rounded-xl bg-[#080512] border border-[#8B5CF6]/30">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#E9D5FF]">
                  KALSHI ENVIRONMENT &amp; EXECUTION LOCK
                </div>
                {safetyLock.showRealFundsBadge && (
                  <span
                    data-testid="apikeys-real-funds-prod-badge"
                    className="px-2 py-0.5 rounded bg-[#EF4444]/20 border border-[#EF4444] text-[#FCA5A5] font-mono-num text-[10px] font-bold uppercase tracking-wide"
                  >
                    {PRODUCTION_REAL_FUNDS_BADGE}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-1.5 font-mono-num text-xs">
                {[
                  {
                    id: 'demo' as const,
                    label: '🧪 Kalshi Demo (external-api.demo.kalshi.co)',
                    locked: false,
                    badge: 'PAPER / SAFE',
                  },
                  {
                    id: 'sim' as const,
                    label: '🎮 Local Simulation Mode',
                    locked: false,
                    badge: 'OFFLINE SAFE',
                  },
                  {
                    id: 'prod' as const,
                    label: safetyLock.disableProductionSwitch
                      ? '🔒 Kalshi Production (Backend Offline)'
                      : '⚠️ Kalshi Production (external-api.kalshi.com)',
                    locked: safetyLock.disableProductionSwitch,
                    badge: PRODUCTION_REAL_FUNDS_BADGE,
                  },
                ].map((env) => (
                  <button
                    key={env.id}
                    type="button"
                    disabled={env.locked}
                    data-testid={`apikeys-kalshi-env-${env.id}`}
                    onClick={() => {
                      if (env.id === 'prod') {
                        if (safetyLock.disableProductionSwitch) return;
                        setArmLiveModalOpen(true);
                        return;
                      }
                      onUpdateConfig((prev) => ({
                        ...prev,
                        kalshiEnv: env.id,
                        executionMode: 'paper',
                      }));
                      if (env.id === 'demo' && !safetyLock.isBackendOffline) {
                        void setServerKalshiEnv('demo');
                      }
                    }}
                    className={`p-2 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex flex-wrap items-center justify-between gap-2 ${
                      config.kalshiEnv === env.id && !env.locked
                        ? env.id === 'prod'
                          ? 'bg-[#EF4444]/20 border-[#EF4444] text-white font-bold'
                          : 'bg-[#A855F7]/25 border-[#A855F7] text-white font-bold'
                        : 'bg-[#120926]/70 border-[#8B5CF6]/25 text-[#A78BFA]'
                    }`}
                  >
                    <span className="min-w-0">{env.label}</span>
                    {env.id === 'prod' && (
                      <span
                        data-testid="apikeys-prod-option-real-funds-badge"
                        className="shrink-0 px-1.5 py-0.5 rounded bg-[#EF4444]/20 border border-[#EF4444]/70 text-[#FCA5A5] text-[9px] font-bold uppercase tracking-wide"
                      >
                        {env.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  data-testid="apikeys-paper-mode-btn"
                  onClick={() =>
                    onUpdateConfig((prev) => ({ ...prev, executionMode: 'paper' }))
                  }
                  className={`p-2 rounded-xl border font-mono-num text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    config.executionMode === 'paper' || !canArmLiveTrading
                      ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                      : 'bg-[#120926] border-[#8B5CF6]/25 text-[#6D5B97]'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>PAPER MODE</span>
                </button>
                <button
                  type="button"
                  disabled={!canArmLiveTrading}
                  data-testid="apikeys-live-armed-btn"
                  title={
                    safetyLock.isBackendOffline
                      ? 'Locked: Deploy and connect your QUORUM backend first'
                      : canArmLiveTrading
                        ? 'Requires 2-step confirmation (type ARM LIVE)'
                        : 'Locked: Verify your Kalshi API key before arming live execution'
                  }
                  onClick={() => {
                    if (!canArmLiveTrading) return;
                    setArmLiveModalOpen(true);
                  }}
                  className={`p-2 rounded-xl border font-mono-num text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    config.executionMode === 'live_armed' && canArmLiveTrading
                      ? 'bg-[#EF4444]/25 border-[#EF4444] text-[#FCA5A5]'
                      : 'bg-[#120926] border-[#8B5CF6]/25 text-[#6D5B97]'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span>
                    {safetyLock.isBackendOffline
                      ? 'BACKEND OFFLINE'
                      : canArmLiveTrading
                        ? 'LIVE ARMED'
                        : 'LIVE LOCKED'}
                  </span>
                </button>
              </div>
            </div>

            <div className={`p-3 rounded-xl font-mono-num text-xs space-y-1.5 border ${
              kalshiConnected
                ? 'bg-[#00F59B]/10 border-[#00F59B]/50'
                : 'bg-[#120926] border-[#8B5CF6]/35'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-[#A78BFA]">Kalshi Account Balance:</span>
                <span className={kalshiConnected ? 'text-[#00F59B] font-bold' : 'text-amber-300 font-bold'}>
                  {kalshiConnected ? 'LIVE VERIFIED' : 'NOT VERIFIED'}
                </span>
              </div>
              <div
                data-testid="kalshi-live-balance-readout"
                className={`text-sm font-bold ${kalshiConnected ? 'text-[#00F59B]' : 'text-white'}`}
              >
                {kalshiConnected && typeof kalshiLiveBalanceUsd === 'number'
                  ? `Live Cash Balance: $${kalshiLiveBalanceUsd.toFixed(2)}`
                  : 'Run Save & Test to fetch live balance from Kalshi Trade API v2'}
              </div>
              <div
                data-testid="kalshi-verified-record-summary"
                className="text-[11px] text-[#E9D5FF]"
              >
                Active Endpoint: <strong>{config.kalshiEnv === 'demo' ? 'external-api.demo.kalshi.co' : 'external-api.kalshi.com'}</strong> · Mode: <strong>{config.executionMode === 'paper' ? 'PAPER' : 'LIVE'}</strong>
              </div>
              <div
                data-testid="kalshi-vm-preview-note"
                className="text-[10px] text-[#A78BFA] leading-snug pt-0.5 border-t border-[#8B5CF6]/25"
              >
                Historical archive benchmark: {kalshiSettledTradesCount} settled trades · +${kalshiTotalPnlUsd.toFixed(2)} realized P&amp;L.
              </div>
            </div>

            <KalshiDemoProxyTestCard
              isBackendOffline={safetyLock.isBackendOffline}
              onResult={handleDemoProxyCheckResult}
              externalTriggerRef={demoProxyTriggerRef}
            />
          </div>
        </div>
      </div>

      {/* =====================================================================
          SECTION 2: GENERAL / UNIVERSAL MASTER API KEY SECTION
          (1 Key for All AI + Search Grounding + Bot Control)
         ===================================================================== */}
      <div
        data-testid="universal-api-key-section"
        className="krypt-card p-4 md:p-5 space-y-4 border border-[#A855F7]/40"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#A855F7]" />
            <div className="text-xs font-bold uppercase tracking-wide text-white">
              2. GENERAL / UNIVERSAL MASTER API KEY SECTION (1 KEY FOR ALL AI + SEARCH + BOT CONTROL)
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono-num font-bold bg-[#00F59B]/15 border border-[#00F59B]/50 text-[#00F59B]">
            Automatic Fallback for All 6 Council Agents + MarketSearchGroundingPanel
          </span>
        </div>

        <p className="text-xs text-[#A78BFA]">
          Configure a single master key (OPENROUTER_API_KEY or GEMINI_API_KEY) that acts as the automatic fallback for all 6 Council agents (THE QUANT, PANIC, RISK, DOUBT, FOMO, GREED) AND powers MarketSearchGroundingPanel (/api/ground-market). Without external AI keys configured, the Council runs honestly on the Local Rule-Based Engine ($0.00).
        </p>

        {universalStatusBanner && (
          <div
            data-testid="universal-connection-status-banner"
            className="px-3.5 py-2 rounded-xl bg-[#00F59B]/15 border border-[#00F59B]/50 font-mono-num text-xs text-[#00F59B] font-bold flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{universalStatusBanner}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* OpenRouter Master Key */}
          <div className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="universal-openrouter-key-input"
                className="font-bold text-white"
              >
                OpenRouter Master Key (OPENROUTER_API_KEY)
              </label>
              <span className="font-mono-num text-[10px] text-[#00F59B]">
                {openRouterKeyMasked}
              </span>
            </div>
            <input
              id="universal-openrouter-key-input"
              data-testid="universal-openrouter-key-input"
              type="password"
              value={openRouterKeyInput}
              onChange={(e) => setOpenRouterKeyInput(e.target.value)}
              placeholder="Paste OpenRouter Master Key (1 key for Claude Sonnet 4, DeepSeek-R1, GPT-4.1, Gemini)"
              className="w-full px-3 py-2 rounded-lg bg-[#120926] border border-[#A855F7]/40 font-mono-num text-xs text-white focus:outline-none focus:border-[#00F59B]"
            />
            <div className="text-[10px] text-[#A78BFA] font-mono-num">
              Routes to Claude Sonnet 4, DeepSeek-R1, GPT-4.1 / o3-mini, and Gemini 2.5 Pro (falls back to local rule-based engine when blank).
            </div>
          </div>

          {/* Google Gemini Universal Key */}
          <div className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="universal-gemini-key-input"
                className="font-bold text-white"
              >
                Google Gemini Key (GEMINI_API_KEY)
              </label>
              <span className="font-mono-num text-[10px] text-[#00F59B]">
                {geminiKeyMasked}
              </span>
            </div>
            <input
              id="universal-gemini-key-input"
              data-testid="universal-gemini-key-input"
              type="password"
              value={geminiKeyInput}
              onChange={(e) => setGeminiKeyInput(e.target.value)}
              placeholder="Paste Google Gemini API Key (Powers Search Grounding + AI Fallback)"
              className="w-full px-3 py-2 rounded-lg bg-[#120926] border border-[#A855F7]/40 font-mono-num text-xs text-white focus:outline-none focus:border-[#00F59B]"
            />
            <div className="text-[10px] text-[#A78BFA] font-mono-num">
              Powers /api/ground-market (MarketSearchGroundingPanel) + universal agent fallback.
            </div>
          </div>

          {/* General Bot Control Token (BOTCTL_API_TOKEN) */}
          <div className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="universal-botctl-token-input"
                className="font-bold text-white"
              >
                Bot Control Token (BOTCTL_API_TOKEN)
              </label>
              <span className="font-mono-num text-[10px] text-[#00F59B]">
                {botctlTokenMasked}
              </span>
            </div>
            <input
              id="universal-botctl-token-input"
              data-testid="universal-botctl-token-input"
              type="password"
              value={botctlTokenInput}
              onChange={(e) => setBotctlTokenInput(e.target.value)}
              placeholder="Server-managed bot control token"
              className="w-full px-3 py-2 rounded-lg bg-[#120926] border border-[#A855F7]/40 font-mono-num text-xs text-white focus:outline-none focus:border-[#00F59B]"
            />
            <div className="text-[10px] text-[#A78BFA] font-mono-num">
              Authenticates 1-click Pause, Resume, Kill Switch, Bet With Whale, Buy, and Sell with botctl_api.py.
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid="save-test-universal-keys-btn"
          disabled={universalTesting}
          onClick={handleSaveAndTestUniversalKeys}
          className="w-full py-2.5 px-4 rounded-xl font-mono-num text-xs font-bold bg-[#A855F7]/25 border border-[#A855F7] text-white hover:bg-[#A855F7]/40 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Plug className="w-4 h-4 text-[#00F59B]" />
          <span>
            {universalTesting
              ? 'Saving & Verifying Universal Master Keys...'
              : 'Save & Test Connection — Universal AI Key + Search Grounding + BotCtl Token (chmod 600)'}
          </span>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[10px] text-[#A78BFA] font-mono-num">
            Emergency Key Hygiene: Wipe stored BYOK credentials &amp; clear Firestore user_secrets immediately.
          </span>
          <button
            type="button"
            data-testid="apikeys-revoke-keys-btn"
            onClick={() => void revokeStoredByokKeys()}
            className="px-3 py-1.5 rounded-lg bg-[#FF3B5C]/15 border border-[#FF3B5C]/60 text-[#FF3B5C] hover:bg-[#FF3B5C]/25 font-mono-num text-[11px] font-bold cursor-pointer"
          >
            Rotate &amp; Revoke Stored BYOK Keys
          </button>
        </div>
      </div>

      {/* =====================================================================
          SECTION 3: DEDICATED AI BOT API KEYS SECTION (OPTIONAL PER-AGENT OVERRIDES)
         ===================================================================== */}
      <div
        data-testid="dedicated-bot-keys-section"
        className="krypt-card p-4 md:p-5 space-y-4 border border-[#06B6D4]/35"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#06B6D4]" />
            <div className="text-xs font-bold uppercase tracking-wide text-white">
              3. DEDICATED AI BOT API KEYS SECTION (OPTIONAL PER-AGENT OVERRIDES)
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono-num font-bold bg-[#06B6D4]/15 border border-[#06B6D4]/50 text-[#22D3EE]">
            Overrides Universal Key Per Agent When Configured
          </span>
        </div>

        <p className="text-xs text-[#A78BFA]">
          Optional individual provider keys if you want specific AI bots to call their native provider API directly instead of falling back to the General Universal AI Key (OPENROUTER_API_KEY / GEMINI_API_KEY).
        </p>

        {dedicatedStatusBanner && (
          <div
            data-testid="dedicated-connection-status-banner"
            className="px-3.5 py-2 rounded-xl bg-[#00F59B]/15 border border-[#00F59B]/50 font-mono-num text-xs text-[#00F59B] font-bold flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{dedicatedStatusBanner}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* ANTHROPIC_API_KEY -> Anthropic (Claude Sonnet 4) */}
          <div className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="dedicated-anthropic-key-input"
                className="font-bold text-white"
              >
                Anthropic (Claude Sonnet 4)
              </label>
              <span className="font-mono-num text-[10px] text-[#00F59B]">
                {anthropicKeyMasked}
              </span>
            </div>
            <input
              id="dedicated-anthropic-key-input"
              data-testid="dedicated-anthropic-key-input"
              type="password"
              value={anthropicKeyInput}
              onChange={(e) => setAnthropicKeyInput(e.target.value)}
              placeholder="Optional ANTHROPIC_API_KEY (Claude Sonnet 4)"
              className="w-full px-3 py-2 rounded-lg bg-[#120926] border border-[#A855F7]/40 font-mono-num text-xs text-white focus:outline-none focus:border-[#00F59B]"
            />
            <div className="text-[10px] text-[#A78BFA] font-mono-num">
              Direct Anthropic API (<code>ANTHROPIC_API_KEY</code>) for <strong>Claude Sonnet 4</strong> — leave blank to use General Key or local rule-based engine.
            </div>
          </div>

          {/* DEEPSEEK_API_KEY -> DeepSeek (DeepSeek-R1) */}
          <div className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="dedicated-deepseek-key-input"
                className="font-bold text-white"
              >
                DeepSeek (DeepSeek-R1)
              </label>
              <span className="font-mono-num text-[10px] text-[#00F59B]">
                {deepseekKeyMasked}
              </span>
            </div>
            <input
              id="dedicated-deepseek-key-input"
              data-testid="dedicated-deepseek-key-input"
              type="password"
              value={deepseekKeyInput}
              onChange={(e) => setDeepseekKeyInput(e.target.value)}
              placeholder="Optional DEEPSEEK_API_KEY (DeepSeek-R1)"
              className="w-full px-3 py-2 rounded-lg bg-[#120926] border border-[#A855F7]/40 font-mono-num text-xs text-white focus:outline-none focus:border-[#00F59B]"
            />
            <div className="text-[10px] text-[#A78BFA] font-mono-num">
              Direct DeepSeek API (<code>DEEPSEEK_API_KEY</code>) for <strong>DeepSeek-R1</strong> — leave blank to use General Key or local rule-based engine.
            </div>
          </div>

          {/* OPENAI_API_KEY -> OpenAI (GPT-4.1 / o3-mini) */}
          <div className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="dedicated-openai-key-input"
                className="font-bold text-white"
              >
                OpenAI (GPT-4.1 / o3-mini)
              </label>
              <span className="font-mono-num text-[10px] text-[#00F59B]">
                {openaiKeyMasked}
              </span>
            </div>
            <input
              id="dedicated-openai-key-input"
              data-testid="dedicated-openai-key-input"
              type="password"
              value={openaiKeyInput}
              onChange={(e) => setOpenaiKeyInput(e.target.value)}
              placeholder="Optional OPENAI_API_KEY (GPT-4.1 / o3-mini)"
              className="w-full px-3 py-2 rounded-lg bg-[#120926] border border-[#A855F7]/40 font-mono-num text-xs text-white focus:outline-none focus:border-[#00F59B]"
            />
            <div className="text-[10px] text-[#A78BFA] font-mono-num">
              Direct OpenAI API (<code>OPENAI_API_KEY</code>) for <strong>GPT-4.1</strong> and <strong>o3-mini</strong> — leave blank to use General Key or local rule-based engine.
            </div>
          </div>
        </div>

        {/* Live Per-Bot Routing Table */}
        {agentRoutingList.length > 0 && (
          <div
            data-testid="dedicated-bot-routing-status-grid"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-1 font-mono-num text-[11px]"
          >
            {agentRoutingList.map((item) => (
              <div
                key={item.botDisplayName}
                className="p-2.5 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 space-y-0.5"
              >
                <div className="font-bold text-white">
                  {formatHonestModelLabel(item.botDisplayName, true)}
                </div>
                <div className="text-[10px] text-[#00F59B]">
                  {item.keySource === 'dedicated' ||
                  item.keySource === 'dedicated-override'
                    ? `🔑 Dedicated (${item.activeEnvKeyName})`
                    : `🌐 Universal Fallback (${item.activeEnvKeyName})`}
                </div>
                <div className="text-[10px] text-[#A78BFA]">
                  Key: {item.keyMasked}
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          data-testid="save-test-dedicated-keys-btn"
          disabled={dedicatedTesting}
          onClick={handleSaveAndTestDedicatedKeys}
          className="w-full py-2.5 px-4 rounded-xl font-mono-num text-xs font-bold bg-[#06B6D4]/20 border border-[#06B6D4] text-[#22D3EE] hover:bg-[#06B6D4]/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Plug className="w-4 h-4" />
          <span>
            {dedicatedTesting
              ? 'Saving & Testing Dedicated Bot Keys...'
              : 'Save & Test Connection — Dedicated AI Bot Override Keys (chmod 600)'}
          </span>
        </button>
      </div>

      {/* =====================================================================
          LOCAL / OFFLINE AI ENGINE (OLLAMA / LM STUDIO · $0 API COST)
         ===================================================================== */}
      <div
        data-testid="local-ai-engine-section"
        className="krypt-card p-4 md:p-5 space-y-4 border border-[#047857]/35 dark:border-[#10B981]/35 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Server className="w-4 h-4 shrink-0 text-[#047857] dark:text-[#34D399]" />
            <div className="text-xs font-bold uppercase tracking-wide text-white min-w-0 break-words">
              LOCAL / OFFLINE AI ENGINE (OLLAMA / LM STUDIO · $0 API COST)
            </div>
          </div>
          <span
            data-testid="local-ai-status-badge"
            data-status={localAiStatus}
            className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono-num font-bold border ${
              localAiStatus === 'connected'
                ? 'bg-[#ECFDF5] border-[#047857] text-[#065F46] dark:bg-[#10B981]/15 dark:border-[#10B981]/60 dark:text-[#34D399]'
                : localAiStatus === 'error'
                  ? 'bg-[#FEE2E2] border-[#B91C1C] text-[#991B1B] dark:bg-[#EF4444]/15 dark:border-[#EF4444]/60 dark:text-[#FCA5A5]'
                  : localAiStatus === 'testing'
                    ? 'bg-[#F3F2EE] border-[#575652] text-[#141413] dark:bg-[#1C1C1A] dark:border-[#8E8D86]/60 dark:text-[#F5F5F3]'
                    : 'bg-[#FEF3C7] border-[#B45309] text-[#78350F] dark:bg-amber-500/15 dark:border-amber-500/60 dark:text-amber-200'
            }`}
          >
            {localAiStatus === 'testing' ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : localAiStatus === 'connected' ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : localAiStatus === 'error' ? (
              <AlertTriangle className="w-3 h-3" />
            ) : (
              <Radio className="w-3 h-3" />
            )}
            <span>
              {localAiStatus === 'connected'
                ? `CONNECTED · ${localAiDetectedModels.length} ${
                    localAiDetectedModels.length === 1 ? 'model' : 'models'
                  }`
                : localAiStatus === 'testing'
                  ? 'TESTING…'
                  : localAiStatus === 'error'
                    ? 'ERROR'
                    : 'OFFLINE'}
            </span>
          </span>
        </div>

        <p className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 text-[11px] text-[#C4B5FD] leading-relaxed">
          Runs against your local Ollama or LM Studio server on loopback (<code className="text-white font-mono-num">127.0.0.1</code>) — zero API cost and no data leaves your machine. On cloud previews (Cloud Run), this reports Offline unless running locally or on your self-hosted VM.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 min-w-0">
          {/* Loopback Base URL Input */}
          <div className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 space-y-1.5 min-w-0">
            <label
              htmlFor="local-ai-base-url-input"
              className="text-xs font-bold text-white block"
            >
              Loopback Base URL (Ollama / LM Studio)
            </label>
            <input
              id="local-ai-base-url-input"
              data-testid="local-ai-base-url-input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={localAiBaseUrl}
              onChange={(e) => setLocalAiBaseUrl(e.target.value)}
              placeholder={DEFAULT_LOCAL_AI_BASE_URL}
              className="w-full min-w-0 px-3 py-2 rounded-lg bg-[#120926] border border-[#A855F7]/40 font-mono-num text-xs text-white focus:outline-none focus:border-[#047857] dark:focus:border-[#10B981]"
            />
            <div className="text-[10px] text-[#A78BFA] font-mono-num break-words">
              Strict loopback only: <code className="text-white">http://127.0.0.1:11434/v1</code> (Ollama) or <code className="text-white">http://127.0.0.1:1234/v1</code> (LM Studio).
            </div>
          </div>

          {/* Model Selector / Input + Quick-Fill Chips */}
          <div className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 space-y-1.5 min-w-0">
            <label
              htmlFor="local-ai-model-input"
              className="text-xs font-bold text-white block"
            >
              Local Open-Source Model
            </label>
            <input
              id="local-ai-model-input"
              data-testid="local-ai-model-input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={localAiModel}
              onChange={(e) => setLocalAiModel(e.target.value)}
              placeholder={DEFAULT_LOCAL_AI_MODEL}
              className="w-full min-w-0 px-3 py-2 rounded-lg bg-[#120926] border border-[#A855F7]/40 font-mono-num text-xs text-white focus:outline-none focus:border-[#047857] dark:focus:border-[#10B981]"
            />
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10px] text-[#A78BFA] font-mono-num mr-0.5">Quick-fill:</span>
              {localAiPresets.map((preset) => {
                const isSelected = localAiModel.trim() === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    data-testid={`local-ai-preset-${preset}`}
                    aria-pressed={isSelected}
                    onClick={() => setLocalAiModel(preset)}
                    className={`px-2 py-0.5 rounded-lg border font-mono-num text-[10px] font-bold cursor-pointer transition-colors break-all ${
                      isSelected
                        ? 'bg-[#ECFDF5] border-[#047857] text-[#065F46] dark:bg-[#10B981]/20 dark:border-[#10B981] dark:text-[#34D399]'
                        : 'bg-[#120926] border-[#8B5CF6]/35 text-[#E9D5FF] hover:border-[#047857] dark:hover:border-[#10B981]/70'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Detected Local Models (when reachable) */}
        {localAiDetectedModels.length > 0 && (
          <div
            data-testid="local-ai-detected-models"
            className="p-3 rounded-xl bg-[#080512] border border-[#047857]/35 dark:border-[#10B981]/35 space-y-2 min-w-0"
          >
            <div className="text-[10px] font-mono-num font-bold uppercase tracking-wide text-[#065F46] dark:text-[#34D399]">
              Detected Models on Loopback ({localAiDetectedModels.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {localAiDetectedModels.map((modelName) => {
                const isActive = localAiModel.trim() === modelName;
                return (
                  <button
                    key={modelName}
                    type="button"
                    onClick={() => setLocalAiModel(modelName)}
                    className={`px-2 py-0.5 rounded-lg border font-mono-num text-[10px] font-bold cursor-pointer transition-colors max-w-full break-all ${
                      isActive
                        ? 'bg-[#ECFDF5] border-[#047857] text-[#065F46] dark:bg-[#10B981]/25 dark:border-[#10B981] dark:text-[#34D399]'
                        : 'bg-[#120926] border-[#8B5CF6]/35 text-[#E9D5FF] hover:border-[#047857] dark:hover:border-[#10B981]/70'
                    }`}
                  >
                    {modelName}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Inline Status / Feedback Banner */}
        {localAiFeedback && (
          <div
            role="status"
            data-testid="local-ai-feedback-banner"
            data-kind={localAiFeedback.kind}
            className={`px-3.5 py-2.5 rounded-xl border font-mono-num text-xs flex items-start gap-2 min-w-0 ${
              localAiFeedback.kind === 'success'
                ? 'bg-[#ECFDF5] border-[#047857] text-[#065F46] dark:bg-[#10B981]/15 dark:border-[#10B981]/60 dark:text-[#D1FAE5]'
                : localAiFeedback.kind === 'error'
                  ? 'bg-[#FEE2E2] border-[#B91C1C] text-[#991B1B] dark:bg-[#EF4444]/15 dark:border-[#EF4444]/60 dark:text-[#FEE2E2]'
                  : 'bg-[#FEF3C7] border-[#B45309] text-[#78350F] dark:bg-amber-500/15 dark:border-amber-500/60 dark:text-amber-200'
            }`}
          >
            {localAiFeedback.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="leading-snug break-words min-w-0">{localAiFeedback.message}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="local-ai-test-btn"
            disabled={localAiStatus === 'testing' || localAiSaving}
            onClick={() => void handleTestLocalEngine()}
            className="w-full sm:w-auto sm:flex-1 py-2.5 px-4 rounded-xl font-mono-num text-xs font-bold bg-[#ECFDF5] border border-[#047857] text-[#065F46] hover:bg-[#D1FAE5] dark:bg-[#10B981]/15 dark:border-[#10B981] dark:text-[#34D399] dark:hover:bg-[#10B981]/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <RefreshCw className={`w-4 h-4 shrink-0 ${localAiStatus === 'testing' ? 'animate-spin' : ''}`} />
            <span>{localAiStatus === 'testing' ? 'Testing Local Engine…' : 'Test Local Engine'}</span>
          </button>

          <button
            type="button"
            data-testid="local-ai-save-btn"
            disabled={localAiSaving || localAiStatus === 'testing'}
            onClick={() => void handleSaveLocalEngine()}
            className="w-full sm:w-auto sm:flex-1 py-2.5 px-4 rounded-xl font-mono-num text-xs font-bold bg-[#F3E8FF] border border-[#7E22CE] text-[#581C87] hover:bg-[#E9D5FF] dark:bg-[#9333EA]/25 dark:border-[#9333EA] dark:text-[#F5F5F3] dark:hover:bg-[#9333EA]/40 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Plug className="w-4 h-4 shrink-0" />
            <span>{localAiSaving ? 'Saving Local Engine…' : 'Save Local Engine'}</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          WHERE TO GET EACH KEY (AND WHAT YOU ALREADY HAVE) + .ENV.LOCAL CLI
         ===================================================================== */}
      <div
        data-testid="where-to-get-keys-guide"
        className="krypt-card p-4 md:p-5 space-y-4 border border-[#8B5CF6]/35"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#00F59B]" />
            <div className="text-xs font-bold uppercase tracking-wide text-white">
              WHERE TO GET EACH KEY (AND WHAT YOU ALREADY HAVE IN YOUR ARCHIVE)
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono-num bg-[#120926] border border-[#A855F7]/40 text-[#E9D5FF]">
            Server-managed secret store · Never exposed to browser
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-mono-num text-xs">
            <thead>
              <tr className="border-b border-[#8B5CF6]/30 text-[10px] uppercase text-[#A78BFA]">
                <th className="py-2 pr-3">Key Type</th>
                <th className="py-2 px-3">What It Powers in Your App</th>
                <th className="py-2 pl-3">Where to Get It / Current Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#8B5CF6]/20 text-[11px]">
              <tr>
                <td className="py-2.5 pr-3 font-bold text-[#00F59B]">
                  1. Kalshi API Key (Server-Managed)
                </td>
                <td className="py-2.5 px-3 text-[#E2E8F0]">
                  Authenticates your Kalshi account (<strong>equity ${(kalshiLiveBalanceUsd ?? telemetry.equityUsd).toFixed(2)}</strong>, <strong>{kalshiSettledTradesCount} settled trades</strong>, <strong>{kalshiTotalPnlUsd >= 0 ? '+$' : '-$'}{Math.abs(kalshiTotalPnlUsd).toFixed(2)} realized</strong> · <em>{kalshiConnected ? 'Kalshi Verified' : 'Snapshot / Unverified'}</em>), positions, fills, and orders on the backend.
                </td>
                <td className="py-2.5 pl-3 text-[#A78BFA]">
                  Stored server-side in the encrypted secret store; browser only receives masked key ID preview (<code>{kalshiKeyIdMasked}</code>). Manage keys at <strong>Kalshi.com → Account Settings → Profile → API Keys</strong>.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-bold text-[#A855F7]">
                  2. General / Universal AI Key (Recommended)
                </td>
                <td className="py-2.5 px-3 text-[#E2E8F0]">
                  Powers all 6 Council agents (<code>THE QUANT</code>, <code>PANIC</code>, <code>RISK</code>, <code>DOUBT</code>, <code>FOMO</code>, <code>GREED</code>) + Google Search Grounding with 1 single key.
                </td>
                <td className="py-2.5 pl-3 text-[#A78BFA]">
                  • <strong>OpenRouter (OPENROUTER_API_KEY)</strong>: <code>https://openrouter.ai/settings/keys</code><br />
                  • <strong>Google Gemini (GEMINI_API_KEY)</strong>: <code>https://aistudio.google.com/app/apikey</code>
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-bold text-[#22D3EE]">
                  3. Individual AI Bot Keys (Optional)
                </td>
                <td className="py-2.5 px-3 text-[#E2E8F0]">
                  Direct provider keys if you don&apos;t use a single General OpenRouter key.
                </td>
                <td className="py-2.5 pl-3 text-[#A78BFA]">
                  • <strong>Claude (ANTHROPIC_API_KEY)</strong>: <code>https://console.anthropic.com/settings/keys</code><br />
                  • <strong>DeepSeek (DEEPSEEK_API_KEY)</strong>: <code>https://platform.deepseek.com/api_keys</code><br />
                  • <strong>OpenAI (OPENAI_API_KEY)</strong>: <code>https://platform.openai.com/api-keys</code>
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-bold text-[#F59E0B]">
                  4. General Bot Control Token (BOTCTL_API_TOKEN)
                </td>
                <td className="py-2.5 px-3 text-[#E2E8F0]">
                  Connects the React UI buttons (<code>Pause</code>, <code>Resume</code>, <code>Kill Switch</code>, and confirmed orders) to the server bridge.
                </td>
                <td className="py-2.5 pl-3 text-[#A78BFA]">
                  Stored server-side in the encrypted secret store (Masked: <code>{botctlTokenMasked}</code>).
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Reference Environment Variable Template */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#E9D5FF]">
              Server Environment Variable Reference Template:
            </span>
            <button
              type="button"
              data-testid="copy-env-local-snippet-btn"
              onClick={() => {
                navigator.clipboard?.writeText(envLocalCliSnippet).catch(() => {});
                setCopiedEnvSnippet(true);
                setTimeout(() => setCopiedEnvSnippet(false), 2000);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#A855F7]/20 border border-[#A855F7]/50 font-mono-num text-[10px] text-[#00F59B] cursor-pointer"
            >
              {copiedEnvSnippet ? '✔ Copied Template' : '📋 Copy Env Template'}
            </button>
          </div>
          <pre className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/30 font-mono-num text-[10.5px] text-[#00F59B] overflow-x-auto leading-relaxed">
            {envLocalCliSnippet}
          </pre>
        </div>
      </div>

      {/* Live AI Bot Chat Console inside API Keys View for immediate testing */}
      <LiveAgentChatConsole title="LIVE AI BOT & COUNCIL TEST CONSOLE (USES DEDICATED KEY OR UNIVERSAL FALLBACK)" />


      {/* Card 3: Upgraded AI AGENT / COUNCIL MODEL ROUTING (Full-Width Frontier Matrix & Per-Persona Routing) */}
      <div
        data-testid="council-model-routing-card"
        className="krypt-card p-4 md:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#A855F7]" />
            <div className="text-xs font-bold uppercase tracking-wide text-white">
              3. AI AGENT / COUNCIL MODEL ROUTING
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono-num font-bold bg-[#A855F7]/20 border border-[#A855F7]/50 text-[#E9D5FF]">
            BenchLM & GPQA Frontier Routing Active
          </span>
        </div>

        <p className="text-xs text-[#A78BFA] leading-relaxed">
          Select the primary reasoning model or multi-agent Frontier Ensemble used by server-side Council debates (DOUBT, PANIC, GREED, FOMO, THE QUANT, RISK, and CHAIR MOGGY). Click any row in the Dimension of Intelligence matrix below to route Council deliberation, or override individual personas.
        </p>

        {/* 1. Expanded Active Council Deliberation Model Selector & Council Routing Model HUD */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="active-council-model-select"
              className="text-xs text-[#A78BFA] font-semibold block"
            >
              Active Council Deliberation Model
            </label>
            <span
              data-testid="active-model-hud-latency-readout"
              className="font-mono-num tabular-nums text-[10px] text-[#A78BFA]/85"
            >
              Active Eval: <strong className="text-[#00F59B]">{hudLatency.activeModelMetric.currentLatencyMs}ms</strong> · p95 {hudLatency.activeModelMetric.p95Ms}ms · Fleet Avg {hudLatency.fleetAvgMs}ms
            </span>
          </div>
          <select
            id="active-council-model-select"
            aria-label="Active Council Deliberation Model"
            data-testid="active-council-model-select"
            value={activeModel}
            onChange={(e) => handleSelectActiveModel(e.target.value as CouncilModelId)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#080512] border border-[#A855F7]/55 font-mono-num text-xs text-white focus:outline-none focus:border-[#00F59B] cursor-pointer"
          >
            {COUNCIL_MODEL_OPTIONS.map((opt) => {
              const mLat = hudLatency.byModel[opt.id];
              return (
                <option key={opt.id} value={opt.id}>
                  {formatHonestModelLabel(opt.optionLabel, hasConfiguredExternalAiKeys)} [{mLat.currentLatencyMs}ms]
                </option>
              );
            })}
          </select>

          {/* Council Routing HUD: Frontier Model Selector Strip with Subtle Real-Time Latency (ms) Under Each Model Name */}
          <div
            data-testid="council-routing-hud-models"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-1.5 pt-0.5"
          >
            {COUNCIL_MODEL_OPTIONS.map((opt) => {
              const isSelected = activeModel === opt.id;
              const mLat = hudLatency.byModel[opt.id];
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`council-hud-model-card-${opt.id}`}
                  onClick={() => handleSelectActiveModel(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between font-mono-num ${
                    isSelected
                      ? 'bg-[#A855F7]/25 border-[#A855F7] text-white shadow-[0_0_12px_rgba(168,85,247,0.3)]'
                      : 'bg-[#080512]/90 border-[#8B5CF6]/25 text-[#E9D5FF] hover:border-[#A855F7]/60'
                  }`}
                >
                  <span
                    data-testid={`council-hud-model-name-${opt.id}`}
                    className={`text-[10px] font-bold truncate block ${
                      isSelected ? 'text-[#00F59B]' : 'text-white'
                    }`}
                  >
                    {formatHonestModelLabel(opt.shortName, hasConfiguredExternalAiKeys)}
                  </span>
                  <span
                    data-testid={`council-hud-model-latency-${opt.id}`}
                    className="text-[10px] leading-tight text-[#A78BFA]/75 tabular-nums mt-0.5 block leading-tight"
                  >
                    {mLat.currentLatencyMs}ms · p95 {mLat.p95Ms}ms
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Interactive Dimension of Intelligence Benchmark Matrix Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono-num uppercase tracking-wide text-[#C084FC] font-bold">
              DIMENSION OF INTELLIGENCE BENCHMARK MATRIX (CLICK ROW TO ROUTE)
            </span>
            {activeModel !== 'ensemble-frontier' && (
              <button
                type="button"
                onClick={() => handleSelectActiveModel('ensemble-frontier', 'dim-general-intellect')}
                className="text-[10px] font-mono-num px-2 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7]/50 text-[#E9D5FF] hover:bg-[#A855F7]/35 cursor-pointer"
              >
                ⚡ Reset to Frontier Multi-Agent Ensemble
              </button>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#8B5CF6]/30 bg-[#080512]/90">
            <table
              data-testid="dimension-of-intelligence-table"
              className="w-full text-left border-collapse font-mono-num text-xs"
            >
              <thead>
                <tr className="border-b border-[#8B5CF6]/25 text-[10px] uppercase tracking-wide text-[#6D5B97] bg-[#120926]/90">
                  <th className="py-2.5 px-3">Dimension of Intelligence</th>
                  <th className="py-2.5 px-3">Current Frontier Leader</th>
                  <th className="py-2.5 px-3">Cost per 1k Tokens</th>
                  <th className="py-2.5 px-3">Key Benchmark & Council Assignment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#8B5CF6]/15">
                {DIMENSION_OF_INTELLIGENCE_MATRIX.map((row) => {
                  const isRowActive =
                    selectedDimensionId === row.id ||
                    (selectedDimensionId === null && activeModel === row.targetModelId);
                  const rowLatency =
                    hudLatency.byModel[row.targetModelId] ||
                    getCouncilModelRealtimeLatency(row.targetModelId, hudLatencyTick, row.id);
                  const rowCost = resolveCouncilModelCostProfile(
                    row.targetModelId,
                    rowLatency.currentLatencyMs
                  );
                  return (
                    <tr
                      key={row.id}
                      data-testid={`benchmark-row-${row.id}`}
                      onClick={() => handleSelectActiveModel(row.targetModelId, row.id)}
                      className={`transition-all cursor-pointer ${
                        isRowActive
                          ? 'bg-[#A855F7]/25 text-white shadow-[inset_3px_0_0_#A855F7]'
                          : 'hover:bg-[#A855F7]/10 text-[#E2E8F0]'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-bold text-white whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isRowActive ? 'bg-[#A855F7] shadow-[0_0_8px_#A855F7]' : 'bg-[#6D5B97]/50'
                            }`}
                          />
                          {row.dimension}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex flex-col leading-tight">
                          <span className="font-bold text-[#00F59B]">
                            {formatHonestModelLabel(row.leaderDisplay, hasConfiguredExternalAiKeys)}
                          </span>
                          <span
                            data-testid={`dimension-model-latency-${row.id}`}
                            className="text-[10px] leading-tight text-[#A78BFA]/80 font-mono-num tabular-nums mt-0.5"
                          >
                            {rowLatency.currentLatencyMs}ms eval · p95 {rowLatency.p95Ms}ms
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                        <div className="flex flex-col leading-tight">
                          <span
                            data-testid={`dimension-model-cost-${row.id}`}
                            className="font-bold text-white"
                          >
                            {rowCost.formattedCostPer1k}
                          </span>
                          <span
                            style={{ color: rowCost.efficiencyBadgeColor }}
                            className="text-[10px] leading-tight font-semibold mt-0.5"
                          >
                            Eff {rowCost.efficiencyScore}% · {rowCost.costTier}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[#C4B5FD]">
                        {row.notesAndAssignment}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* 3. Per-Agent Routing Pills with Recent Vote Confidence Score (0-100%) & Historical Outcome Variance */}
        <div className="space-y-2.5" data-testid="persona-confidence-routing-section">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono-num uppercase tracking-wide text-[#C084FC] font-bold">
                PER-PERSONA MODEL ROUTING & RECENT VOTE CONFIDENCE SCORE (0-100%)
              </div>
              <p className="text-[11px] text-[#A78BFA]">
                Confidence Score (0–100%) is derived from each persona model&apos;s historical output variance (σ² = Σ(p − y)² / N) against actual resolved Kalshi market outcomes.
              </p>
            </div>

            {/* Ensemble Confidence & Status Indicator Summary Strip */}
            <div
              data-testid="council-ensemble-confidence-strip"
              className="flex flex-wrap items-center gap-1.5 font-mono-num text-[10px]"
            >
              <div
                data-testid="persona-status-legend"
                className="flex items-center gap-2 px-2 py-1 rounded-lg bg-[#080512] border border-[#8B5CF6]/40 text-[10px] tabular-nums whitespace-nowrap"
              >
                <span className="inline-flex items-center gap-1 text-[#00F59B] font-semibold">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: '#00F59B',
                      boxShadow:
                        '0 0 8px rgba(0, 245, 155, 0.85), 0 0 14px rgba(0, 245, 155, 0.4)',
                    }}
                  />
                  Active ({hudLatency.statusCounts.Active})
                </span>
                <button
                  type="button"
                  data-testid="persona-routing-filter-throttled"
                  aria-pressed={personaStatusFilter.hideThrottled}
                  onClick={() =>
                    setPersonaStatusFilter((prev) =>
                      toggleCouncilHudFilterStatus(prev, 'Throttled')
                    )
                  }
                  title="Click to toggle hiding Throttled personas"
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-semibold cursor-pointer transition-all ${
                    personaStatusFilter.hideThrottled
                      ? 'bg-[#F59E0B]/10 border-[#F59E0B]/60 text-[#F59E0B]/60 line-through'
                      : 'border-transparent text-[#F59E0B] hover:border-[#F59E0B]/45 hover:bg-[#F59E0B]/10'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: '#F59E0B',
                      opacity: personaStatusFilter.hideThrottled ? 0.4 : 1,
                      boxShadow: personaStatusFilter.hideThrottled
                        ? 'none'
                        : '0 0 8px rgba(245, 158, 11, 0.85), 0 0 14px rgba(245, 158, 11, 0.4)',
                    }}
                  />
                  Throttled ({hudLatency.statusCounts.Throttled})
                </button>
                <button
                  type="button"
                  data-testid="persona-routing-filter-error"
                  aria-pressed={personaStatusFilter.hideError}
                  onClick={() =>
                    setPersonaStatusFilter((prev) =>
                      toggleCouncilHudFilterStatus(prev, 'Error')
                    )
                  }
                  title="Click to toggle hiding Error personas"
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-semibold cursor-pointer transition-all ${
                    personaStatusFilter.hideError
                      ? 'bg-[#FF3B5C]/10 border-[#FF3B5C]/60 text-[#FF3B5C]/60 line-through'
                      : 'border-transparent text-[#FF3B5C] hover:border-[#FF3B5C]/45 hover:bg-[#FF3B5C]/10'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: '#FF3B5C',
                      opacity: personaStatusFilter.hideError ? 0.4 : 1,
                      boxShadow: personaStatusFilter.hideError
                        ? 'none'
                        : '0 0 8px rgba(255, 59, 92, 0.9), 0 0 14px rgba(255, 59, 92, 0.45)',
                    }}
                  />
                  Error ({hudLatency.statusCounts.Error})
                </button>
              </div>
              <button
                type="button"
                data-testid="persona-routing-filter-active-only"
                aria-pressed={filteredPersonaRouting.isActiveOnlyFilter}
                onClick={() =>
                  setPersonaStatusFilter((prev) =>
                    toggleCouncilHudFilterStatus(prev, 'ActiveOnly')
                  )
                }
                title="Hide both Error and Throttled personas"
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  filteredPersonaRouting.isActiveOnlyFilter
                    ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_12px_rgba(0,245,155,0.28)]'
                    : filteredPersonaRouting.isFilteringActive
                      ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A]'
                      : 'bg-[#080512] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#00F59B]'
                }`}
              >
                {filteredPersonaRouting.isActiveOnlyFilter
                  ? `Active Only (${filteredPersonaRouting.visibleCount}/${filteredPersonaRouting.totalCount})`
                  : 'Active Only'}
              </button>
              <span className="px-2 py-1 rounded-lg bg-[#080512] border border-[#00F59B]/45 text-[#00F59B] font-bold whitespace-nowrap">
                Ensemble Confidence: {confidenceSnapshot.ensembleConfidencePct}%
              </span>
              <span className="px-2 py-1 rounded-lg bg-[#080512] border border-[#A855F7]/40 text-[#E9D5FF] whitespace-nowrap">
                Mean Outcome Var σ²: {confidenceSnapshot.meanHistoricalVariance.toFixed(4)}
              </span>
              <span className="px-2 py-1 rounded-lg bg-[#080512] border border-[#06B6D4]/40 text-[#22D3EE] whitespace-nowrap">
                Top Calibrated: {confidenceSnapshot.highestConfidencePersona.personaId} (
                {confidenceSnapshot.highestConfidencePersona.confidenceScorePct}%)
              </span>
              <button
                type="button"
                data-testid="persona-routing-group-by-model-toggle"
                data-view-layout={personaRoutingLayout}
                aria-pressed={personaRoutingLayout === 'grouped'}
                onClick={() =>
                  setPersonaRoutingLayout((prev) => toggleCouncilHudViewLayout(prev))
                }
                title="Toggle between Flat Persona Grid and Group-by-Model LLM Category View"
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  personaRoutingLayout === 'grouped'
                    ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_12px_rgba(0,245,155,0.28)]'
                    : 'bg-[#080512] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#00F59B]'
                }`}
              >
                {personaRoutingLayout === 'grouped'
                  ? `Grouped by Model (${groupedPersonaRouting.groupCount})`
                  : 'Group by Model'}
              </button>
              <button
                type="button"
                data-testid="persona-routing-sort-toggle"
                data-sort-mode={personaRoutingSortMode}
                onClick={() =>
                  setPersonaRoutingSortMode((prev) => getNextCouncilHudSortMode(prev))
                }
                title="Cycle persona grid sort order: Model Performance Rank, Current Latency (Asc), or Current Latency (Desc)"
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  personaRoutingSortMode === 'rank'
                    ? 'bg-[#080512] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#A855F7]'
                    : personaRoutingSortMode === 'latency-asc'
                      ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_12px_rgba(0,245,155,0.25)]'
                      : 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#F59E0B] shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                }`}
              >
                {getCouncilHudSortModeLabel(personaRoutingSortMode)}
              </button>
              <button
                type="button"
                data-testid="persona-routing-compare-toggle"
                aria-pressed={compareFleetLatency}
                onClick={() => setCompareFleetLatency((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  compareFleetLatency
                    ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_12px_rgba(0,245,155,0.28)]'
                    : 'bg-[#080512] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#A855F7]'
                }`}
              >
                Compare
              </button>
              <button
                type="button"
                data-testid="persona-routing-export-json-btn"
                data-exported-filename={exportedLatencyFile || ''}
                onClick={() => {
                  const res = triggerCouncilLatencyJsonDownload(config, hudLatencyTick);
                  setExportedLatencyFile(res.filename);
                }}
                title="Export current persona latency session metrics to a JSON log file"
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  exportedLatencyFile
                    ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                    : 'bg-[#080512] border-[#06B6D4]/55 text-[#22D3EE] hover:border-[#06B6D4] hover:bg-[#06B6D4]/15'
                }`}
              >
                {exportedLatencyFile ? 'Exported JSON [OK]' : 'Export JSON'}
              </button>
            </div>
          </div>

          {/* Model Group Cost per 1k Tokens & Financial Efficiency Strip */}
          <div
            data-testid="persona-routing-model-cost-row"
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#080512]/90 border border-[#8B5CF6]/35 font-mono-num text-[10px] tabular-nums"
          >
            <div className="flex items-center gap-2">
              <span className="text-[#C084FC] font-bold uppercase tracking-wide">
                Cost per 1k tokens (Model Groups):
              </span>
              <span className="px-2 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/40 text-[#00F59B] font-bold">
                Fleet Cycle: {groupedPersonaRouting.formattedFleetTotalCostPer1kCycle} · Avg: {groupedPersonaRouting.formattedFleetAvgCostPer1k}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {groupedPersonaRouting.groups.map((grp) => (
                <div
                  key={`api-cost-chip-${grp.modelId}`}
                  data-testid={`persona-routing-cost-group-item-${grp.modelId}`}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-[#120926] border border-[#8B5CF6]/35"
                >
                  <span style={{ color: grp.accentColor }} className="font-bold">
                    {formatHonestModelLabel(grp.modelBadge, hasConfiguredExternalAiKeys)} ({grp.personaCount}p)
                  </span>
                  <span className="text-white font-bold">
                    {grp.formattedCompactCostPer1k}
                  </span>
                  <span className="text-[#A78BFA]">
                    {grp.avgLatencyMs}ms
                  </span>
                  <span style={{ color: grp.efficiencyBadgeColor }} className="font-bold">
                    Eff {grp.efficiencyScore}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            data-testid="persona-routing-pills"
            data-view-layout={personaRoutingLayout}
            data-model-group-count={groupedPersonaRouting.groupCount}
            data-visible-count={filteredPersonaRouting.visibleCount}
            data-hidden-count={filteredPersonaRouting.hiddenCount}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2 overflow-visible"
          >
            {(() => {
              const flatGridTransitionKey = buildFlatGridTransitionSignature({
                viewLayout: personaRoutingLayout,
                filterState: personaStatusFilter,
                sortMode: personaRoutingSortMode,
              });
              const flatGridContainerVariants =
                buildFlatGridContainerVariants(prefersReducedMotion);
              const flatGridCardVariants =
                buildFlatGridCardVariants(prefersReducedMotion);

              const renderPersonaRoutingPill = (
                { personaId }: SortedCouncilHudPersonaItem,
                pIdx: number,
                useFlatStagger = false
              ) => {
                const personaModelId: CouncilModelId =
                  config.councilWeights[personaId]?.modelId ||
                  DEFAULT_PERSONA_MODEL_ROUTING[personaId] ||
                  'claude-opus-5.5';
                const shortBadge = formatHonestModelLabel(
                  getCouncilModelShortName(personaModelId),
                  telemetry.aiKeysConfigured
                );
                const pColor = PERSONA_COLORS[personaId] || '#A855F7';
                const confProfile = personaConfidenceById.get(personaId);
                const confScore = confProfile?.confidenceScorePct ?? 62;
                const histVariance = confProfile?.historicalVariance ?? 0.032;
                const stdDev = confProfile?.stdDevError ?? 0.179;
                const winAccuracy = getRealAgentAccuracyPct(personaId);
                const recentVote = confProfile?.recentVote ?? 'YES';
                const recentEdge = confProfile?.recentEdgeCents ?? 8.5;
                const settledSamples = confProfile?.settledSamplesCount ?? 144;
                const confColor = getConfidenceColor(confScore);
                const pLat =
                  hudLatency.byPersona[personaId] ||
                  getCouncilModelRealtimeLatency(personaModelId, hudLatencyTick, personaId);
                const gradId = `spark-persona-${personaId.replace(/\s+/g, '-')}`;
                const relGradId = `rel-spark-persona-${personaId.replace(/\s+/g, '-')}`;
                const strokeColor =
                  pLat.trendDirection === 'improving'
                    ? '#00F59B'
                    : pLat.trendDirection === 'rising'
                      ? '#F59E0B'
                      : '#22D3EE';
                const relStrokeColor =
                  pLat.relativeToFleetDeltaMs <= -2
                    ? '#00F59B'
                    : pLat.relativeToFleetDeltaMs >= 2
                      ? '#F59E0B'
                      : '#C084FC';
                const isHovered = hoveredPersonaId === personaId;
                const p50BarPct = Math.min(100, Math.round((pLat.p50Ms / 100) * 100));
                const p90BarPct = Math.min(100, Math.round((pLat.p90Ms / 100) * 100));
                const p99BarPct = Math.min(100, Math.round((pLat.p99Ms / 100) * 100));

                const pillMotion = resolveCouncilPersonaPillFilterMotionProps({
                  personaId,
                  index: pIdx,
                  status: pLat.status,
                  filterState: personaStatusFilter,
                  sortMode: personaRoutingSortMode,
                  viewLayout: personaRoutingLayout,
                  layoutNamespace: 'api-keys-persona-pill',
                });

                const flatStaggerDelay = resolveFlatGridCardStaggerDelay(
                  pIdx,
                  prefersReducedMotion
                );

                return (
                  <motion.div
                    key={personaId}
                    layout={useFlatStagger ? 'position' : pillMotion.layout}
                    layoutId={useFlatStagger ? undefined : pillMotion.layoutId}
                    variants={useFlatStagger ? flatGridCardVariants : undefined}
                    initial={useFlatStagger ? undefined : pillMotion.initial}
                    animate={useFlatStagger ? undefined : pillMotion.animate}
                    exit={useFlatStagger ? undefined : pillMotion.exit}
                    transition={
                      useFlatStagger
                        ? {
                            layout: pillMotion.transition.layout,
                          }
                        : pillMotion.transition
                    }
                    tabIndex={0}
                    data-testid={`persona-pill-${personaId}`}
                    data-pill-motion="active"
                    data-pill-layout-id={pillMotion.layoutId}
                    data-pill-motion-duration={pillMotion.transition.duration}
                    data-pill-motion-delay={
                      useFlatStagger ? flatStaggerDelay : pillMotion.transition.delay
                    }
                    data-flat-stagger-active={String(useFlatStagger)}
                    data-flat-stagger-index={pIdx}
                    data-pill-sort-mode={pillMotion.sortMode}
                    data-pill-resorted={String(pillMotion.isResorted)}
                    data-pill-filter-active={String(pillMotion.isFilteringActive)}
                    data-model-id={personaModelId}
                    data-model-badge={shortBadge}
                    data-latency-ms={pLat.currentLatencyMs}
                    data-fleet-avg-ms={hudLatency.fleetAvgMs}
                    data-relative-fleet-delta-ms={pLat.fleetHeatmap.deltaFromFleetMs}
                    data-relative-fleet-ratio={pLat.fleetHeatmap.relativeRatio}
                    data-heatmap-zone={pLat.fleetHeatmap.heatZone}
                    data-heatmap-intensity={pLat.fleetHeatmap.intensity}
                    data-heatmap-alpha={pLat.fleetHeatmap.backgroundAlpha}
                    onMouseEnter={() => setHoveredPersonaId(personaId)}
                    onMouseLeave={() =>
                      setHoveredPersonaId((prev) => (prev === personaId ? null : prev))
                    }
                    onFocus={() => setHoveredPersonaId(personaId)}
                    onBlur={() =>
                      setHoveredPersonaId((prev) => (prev === personaId ? null : prev))
                    }
                    style={{
                      backgroundImage: pLat.fleetHeatmap.backgroundGradient,
                    }}
                    className="relative group p-2.5 rounded-xl bg-[#120926]/95 border border-[#A855F7]/35 hover:border-[#00F59B]/75 focus-within:border-[#00F59B] focus:outline-none flex flex-col justify-between gap-1.5 transition-colors"
                  >
                    {/* Hover-Triggered Raw p50 / p90 / p99 Model Latency Tooltip */}
                    <div
                      role="tooltip"
                      data-testid={`persona-routing-tooltip-${personaId}`}
                      className={`pointer-events-none absolute bottom-full mb-2 z-50 w-60 p-3 rounded-xl bg-[#080512]/98 border border-[#A855F7]/80 shadow-[0_14px_34px_rgba(0,0,0,0.95),0_0_18px_rgba(168,85,247,0.38)] backdrop-blur-md transition-all duration-150 font-mono-num text-left ${
                        pIdx >= 5 ? 'right-0' : 'left-0'
                      } ${
                        isHovered
                          ? 'opacity-100 visible translate-y-0'
                          : 'opacity-0 invisible translate-y-1 group-hover:opacity-100 group-hover:visible group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:visible group-focus-within:translate-y-0'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-[#8B5CF6]/25">
                        <span className="text-[10px] font-bold text-white truncate">
                          {personaId} · <span className="text-[#00F59B]">{shortBadge}</span>
                        </span>
                        <span
                          className="text-[10px] leading-tight font-bold px-1.5 py-0.5 rounded shrink-0"
                          style={{
                            color: pLat.statusColor,
                            backgroundColor: pLat.statusBadgeBg,
                          }}
                        >
                          {pLat.status}
                        </span>
                      </div>

                      <div className="text-[10px] leading-tight text-[#A78BFA] truncate mt-1">
                        Dim: {pLat.dimension}
                      </div>

                      <div className="mt-2 space-y-1.5">
                        <div className="text-[10px] leading-tight uppercase tracking-wide text-[#C084FC] font-bold">
                          Raw Model Latency Percentiles
                        </div>

                        {/* p50 */}
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                            <span className="text-[#E2E8F0]">p50 (Median)</span>
                            <strong
                              data-testid={`persona-tooltip-p50-${personaId}`}
                              className="text-[#00F59B] font-bold"
                            >
                              {pLat.p50Ms}ms
                            </strong>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#1E1136] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#00F59B]"
                              style={{ width: `${p50BarPct}%` }}
                            />
                          </div>
                        </div>

                        {/* p90 */}
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                            <span className="text-[#E2E8F0]">p90 (90th Pct)</span>
                            <strong
                              data-testid={`persona-tooltip-p90-${personaId}`}
                              className="text-[#22D3EE] font-bold"
                            >
                              {pLat.p90Ms}ms
                            </strong>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#1E1136] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#22D3EE]"
                              style={{ width: `${p90BarPct}%` }}
                            />
                          </div>
                        </div>

                        {/* p99 */}
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                            <span className="text-[#E2E8F0]">p99 (Tail Max)</span>
                            <strong
                              data-testid={`persona-tooltip-p99-${personaId}`}
                              className="text-[#F59E0B] font-bold"
                            >
                              {pLat.p99Ms}ms
                            </strong>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#1E1136] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#F59E0B]"
                              style={{ width: `${p99BarPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 pt-1.5 border-t border-[#8B5CF6]/20 flex items-center justify-between text-[10px] leading-tight text-[#A78BFA]/90 tabular-nums">
                        <span>Live: {pLat.currentLatencyMs}ms</span>
                        <span>p95: {pLat.p95Ms}ms</span>
                        <span className="text-[#C4B5FD]">
                          Spread Δ{pLat.p99Ms - pLat.p50Ms}ms
                        </span>
                      </div>
                    </div>

                    {/* Header: Persona Name + Glowing Status Indicator + Recent Vote */}
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5 font-mono-num text-[10px] font-bold text-white whitespace-nowrap min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: pColor }}
                        />
                        <span className="truncate">{personaId}</span>
                      </span>
                      <span
                        data-testid={`persona-recent-vote-${personaId}`}
                        className={`px-1.5 py-0.5 rounded font-mono-num text-[10px] leading-tight font-bold shrink-0 ${
                          recentVote === 'YES'
                            ? 'bg-[#00F59B]/20 border border-[#00F59B]/50 text-[#00F59B]'
                            : 'bg-[#FF3B5C]/20 border border-[#FF3B5C]/50 text-[#FF3B5C]'
                        }`}
                      >
                        {recentVote}
                      </span>
                    </div>

                    {/* Color-coded Glowing Status Indicator Row (Active / Throttled / Error) */}
                    <div
                      data-testid={`persona-status-indicator-${personaId}`}
                      className="flex items-center justify-between gap-1.5 px-2 py-0.5 rounded-md border border-[#8B5CF6]/25 font-mono-num text-[10px] leading-tight"
                      style={{ backgroundColor: pLat.statusBadgeBg }}
                    >
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <span
                          data-testid={`persona-status-dot-${personaId}`}
                          aria-label={`${personaId} status ${pLat.status}`}
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: pLat.statusColor,
                            boxShadow: pLat.statusGlow,
                          }}
                        />
                        <span
                          data-testid={`persona-status-label-${personaId}`}
                          style={{ color: pLat.statusColor }}
                        >
                          {pLat.status}
                        </span>
                      </span>
                      <span className="text-[10px] leading-tight text-[#E9D5FF]/75 whitespace-nowrap shrink-0">
                        {pLat.tier === 'DEEP-REASON'
                          ? 'DEEP'
                          : pLat.tier === 'ULTRA-FAST'
                            ? 'FAST'
                            : 'NOMINAL'}
                      </span>
                    </div>

                    {/* Active Routed Model Badge + Subtle Latency Metric (in ms) + Recent Latency Sparkline */}
                    <div className="flex flex-col leading-tight font-mono-num min-w-0 gap-1">
                      <div>
                        <span
                          data-testid={`persona-routed-model-name-${personaId}`}
                          className="text-[10px] text-[#00F59B] font-semibold truncate block"
                        >
                          -&gt; {shortBadge}
                        </span>
                        <div className="flex items-center justify-between gap-1 mt-1 pt-1 border-t border-[#8B5CF6]/20 text-[10px] leading-tight tabular-nums">
                          <span
                            data-testid={`persona-current-latency-label-${personaId}`}
                            className="text-[#C4B5FD] font-semibold whitespace-nowrap"
                          >
                            Current Latency
                          </span>
                          <span
                            data-testid={`persona-latency-arrow-${personaId}`}
                            data-trend-direction={pLat.trend5m.direction}
                            data-trend-status={pLat.trend5m.statusKind}
                            aria-label={`${personaId} current latency ${pLat.trend5m.shortLabel} (${pLat.trend5m.formattedDelta5m})`}
                            title={`Current Latency (${pLat.currentLatencyMs}ms) vs last 5m avg (${pLat.trend5m.baseline5mAvgMs}ms): ${pLat.trend5m.shortLabel} (${pLat.trend5m.formattedDelta5m})`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-bold text-[10px] leading-tight shrink-0"
                            style={{
                              color: pLat.trend5m.colorHex,
                              backgroundColor: pLat.trend5m.badgeBg,
                            }}
                          >
                            <svg
                              viewBox="0 0 12 12"
                              className="w-2.5 h-2.5 shrink-0"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              {pLat.trend5m.direction === 'trending-down' ? (
                                <path d="M6 2v8M3 7l3 3 3-3" />
                              ) : pLat.trend5m.direction === 'trending-up' ? (
                                <path d="M6 10V2M3 5l3-3 3 3" />
                              ) : (
                                <path d="M2 6h8M7 3l3 3-3 3" />
                              )}
                            </svg>
                            <span className="sr-only">{pLat.trend5m.arrowSymbol}</span>
                            <span>
                              {pLat.trend5m.delta5mMs > 0
                                ? `+${pLat.trend5m.delta5mMs}`
                                : pLat.trend5m.delta5mMs}
                              ms (5m)
                            </span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 mt-0.5 text-[10px] leading-tight tabular-nums">
                          <span
                            data-testid={`persona-model-latency-${personaId}`}
                            className="text-[#A78BFA]/85"
                          >
                            {pLat.currentLatencyMs}ms · p95 {pLat.p95Ms}ms
                          </span>
                          <span className="text-[#C4B5FD] shrink-0">
                            {recentEdge >= 0 ? '+' : ''}
                            {recentEdge}¢
                          </span>
                        </div>
                      </div>

                      {/* Small Latency Trend Sparkline Chart */}
                      <div
                        data-testid={`persona-latency-sparkline-${personaId}`}
                        className="px-1.5 py-1 rounded-md bg-[#080512]/90 border border-[#8B5CF6]/25 space-y-0.5"
                        title={`${personaId} (${shortBadge}) recent 14-tick latency trend: ${pLat.recentTrendMs.join('ms → ')}ms`}
                      >
                        <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums text-[#A78BFA]/75">
                          <span>
                            {pLat.minTrendMs}–{pLat.maxTrendMs}ms
                          </span>
                          <span
                            data-testid={`persona-latency-delta-${personaId}`}
                            style={{ color: strokeColor }}
                          >
                            {pLat.trendDeltaMs > 0 ? `+${pLat.trendDeltaMs}` : pLat.trendDeltaMs}ms
                          </span>
                        </div>
                        <svg
                          data-testid={`persona-sparkline-svg-${personaId}`}
                          viewBox="0 0 100 22"
                          preserveAspectRatio="none"
                          className="w-full h-4 overflow-visible block"
                          aria-label={`${personaId} recent latency trend sparkline`}
                        >
                          <defs>
                            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.32" />
                              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
                            </linearGradient>
                          </defs>
                          <line
                            x1="0"
                            y1={pLat.sparklineBaselineY}
                            x2="100"
                            y2={pLat.sparklineBaselineY}
                            stroke="#6D5B97"
                            strokeOpacity="0.45"
                            strokeDasharray="2 2"
                            strokeWidth="0.8"
                          />
                          <path d={pLat.sparklineAreaPath} fill={`url(#${gradId})`} />
                          <path
                            d={pLat.sparklineLinePath}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <circle
                            cx={pLat.sparklineLastPoint.x}
                            cy={pLat.sparklineLastPoint.y}
                            r="2"
                            fill={strokeColor}
                          />
                        </svg>
                      </div>

                      {/* Second Sparkline: Relative to Fleet Average (when Compare toggle is active) */}
                      {compareFleetLatency && (
                        <div
                          data-testid={`persona-relative-sparkline-${personaId}`}
                          className="px-1.5 py-1 rounded-md bg-[#080512]/95 border border-[#A855F7]/35 space-y-0.5"
                          title={`${personaId} relative to fleet avg (${hudLatency.fleetAvgMs}ms): ${pLat.relativeToFleetTrendMs.map((d) => `${d > 0 ? '+' : ''}${d}ms`).join(' → ')}`}
                        >
                          <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                            <span className="text-[#C084FC] font-semibold">
                              vs Fleet ({hudLatency.fleetAvgMs}ms)
                            </span>
                            <span
                              data-testid={`persona-relative-delta-${personaId}`}
                              className="font-bold"
                              style={{ color: relStrokeColor }}
                            >
                              {pLat.relativeToFleetDeltaMs > 0
                                ? `+${pLat.relativeToFleetDeltaMs}`
                                : pLat.relativeToFleetDeltaMs}
                              ms
                            </span>
                          </div>
                          <svg
                            data-testid={`persona-relative-sparkline-svg-${personaId}`}
                            viewBox="0 0 100 22"
                            preserveAspectRatio="none"
                            className="w-full h-4 overflow-visible block"
                            aria-label={`${personaId} latency trend relative to fleet average sparkline`}
                          >
                            <defs>
                              <linearGradient id={relGradId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={relStrokeColor} stopOpacity="0.3" />
                                <stop offset="100%" stopColor={relStrokeColor} stopOpacity="0.02" />
                              </linearGradient>
                            </defs>
                            <line
                              x1="0"
                              y1={pLat.relativeSparklineBaselineY}
                              x2="100"
                              y2={pLat.relativeSparklineBaselineY}
                              stroke="#C084FC"
                              strokeOpacity="0.55"
                              strokeDasharray="2 2"
                              strokeWidth="0.9"
                            />
                            <path d={pLat.relativeSparklineAreaPath} fill={`url(#${relGradId})`} />
                            <path
                              d={pLat.relativeSparklineLinePath}
                              fill="none"
                              stroke={relStrokeColor}
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <circle
                              cx={pLat.relativeSparklineLastPoint.x}
                              cy={pLat.relativeSparklineLastPoint.y}
                              r="2"
                              fill={relStrokeColor}
                            />
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* Confidence Score (0-100%) & Historical Outcome Variance Block */}
                    <div className="p-2 rounded-lg bg-[#080512]/90 border border-[#8B5CF6]/25 space-y-1.5 font-mono-num">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-[#A78BFA] uppercase tracking-wide text-[10px] leading-tight">
                          Confidence
                        </span>
                        <strong
                          data-testid={`persona-confidence-score-${personaId}`}
                          className="text-xs font-bold"
                          style={{ color: confColor }}
                        >
                          {confScore}%
                        </strong>
                      </div>

                      {/* 0-100% Confidence Progress Bar */}
                      <div className="w-full h-1.5 rounded-full bg-[#1E1136] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${confScore}%`,
                            backgroundColor: confColor,
                          }}
                        />
                      </div>

                      {/* Historical Variance vs Actual Market Outcomes */}
                      <div
                        data-testid={`persona-variance-readout-${personaId}`}
                        className="flex items-center justify-between text-[10px] leading-tight text-[#C4B5FD]"
                      >
                        <span>Var σ²={histVariance.toFixed(3)}</span>
                        <span className="text-[#22D3EE]">±{(stdDev * 100).toFixed(1)}¢</span>
                      </div>

                      <div className="flex items-center justify-between text-[10px] leading-tight text-[#6D5B97]">
                        <span>Hit: {winAccuracy}%</span>
                        <span>n={settledSamples} mkt</span>
                      </div>

                      {/* Mini 12-contract Historical Outcome Calibration Strip */}
                      {confProfile?.outcomeSamples && (
                        <div
                          className="flex items-center gap-0.5 pt-0.5"
                          title={`Last ${confProfile.outcomeSamples.length} settled market outcomes (Green = Model Forecast Aligned with Actual Outcome, Red = Variance Divergence)`}
                        >
                          {confProfile.outcomeSamples.map((s) => (
                            <span
                              key={s.ticker}
                              className="h-1.5 flex-1 rounded-xs"
                              style={{
                                backgroundColor: s.correctDirection
                                  ? '#00F59B'
                                  : '#FF3B5C',
                                opacity: Math.max(0.45, 1 - s.squaredError * 1.4),
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Per-Persona Model Override Selector */}
                    <select
                      aria-label={`${personaId} Model Override`}
                      data-testid={`persona-model-select-${personaId}`}
                      value={personaModelId}
                      onChange={(e) =>
                        handleOverridePersonaModel(personaId, e.target.value as CouncilModelId)
                      }
                      className="w-full px-1.5 py-1 rounded bg-[#080512] border border-[#8B5CF6]/35 font-mono-num text-[10px] text-[#E9D5FF] cursor-pointer"
                    >
                      {COUNCIL_MODEL_OPTIONS.filter((o) => o.id !== 'ensemble-frontier').map(
                        (opt) => (
                          <option key={opt.id} value={opt.id}>
                            {formatHonestModelLabel(opt.shortName, hasConfiguredExternalAiKeys)}
                          </option>
                        )
                      )}
                    </select>
                  </motion.div>
                );
              };

              if (personaRoutingLayout === 'flat') {
                return (
                  <LayoutGroup id="api-keys-persona-routing-layout-group">
                    <motion.div
                      key={`api-keys-flat-${flatGridTransitionKey}`}
                      data-testid="persona-routing-flat-stagger-grid"
                      data-flat-grid-stagger="active"
                      data-stagger-signature={flatGridTransitionKey}
                      variants={flatGridContainerVariants}
                      initial="hidden"
                      animate="visible"
                      className="col-span-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2 overflow-visible"
                    >
                      {filteredPersonaRouting.visiblePersonas.map((item, pIdx) =>
                        renderPersonaRoutingPill(item, pIdx, true)
                      )}
                    </motion.div>
                  </LayoutGroup>
                );
              }

              return (
                <LayoutGroup id="api-keys-persona-routing-layout-group">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {groupedPersonaRouting.groups.map((group, gIdx) => {
                      const xlSpanClass =
                        group.personaCount >= 4
                          ? 'xl:col-span-4'
                          : group.personaCount === 3
                            ? 'xl:col-span-3'
                            : group.personaCount === 2
                              ? 'xl:col-span-2'
                              : 'xl:col-span-1';
                      const innerCols =
                        group.personaCount >= 4
                          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                          : group.personaCount === 3
                            ? 'grid-cols-1 sm:grid-cols-3'
                            : group.personaCount === 2
                              ? 'grid-cols-1 sm:grid-cols-2'
                              : 'grid-cols-1';
                      return (
                        <motion.div
                          key={group.modelId}
                          layout
                          initial={{ opacity: 0, y: 8, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -6, scale: 0.94 }}
                          transition={{
                            duration: 0.22,
                            ease: [0.22, 1, 0.36, 1],
                            layout: {
                              type: 'spring',
                              stiffness: 440,
                              damping: 34,
                              mass: 0.72,
                            },
                          }}
                          data-testid={`persona-routing-model-group-${group.modelId}`}
                          data-model-id={group.modelId}
                          data-model-badge={group.modelBadge}
                          data-provider-family={group.providerFamily}
                          data-persona-count={group.personaCount}
                          data-avg-latency-ms={group.avgLatencyMs}
                          style={{ borderColor: group.borderColor }}
                          className={`${xlSpanClass} rounded-xl bg-[#080512]/90 border p-2 flex flex-col gap-2 font-mono-num`}
                        >
                          <div
                            data-testid={`persona-routing-model-group-header-${group.modelId}`}
                            style={{ backgroundColor: group.badgeBg }}
                            className="flex flex-col gap-1 px-2.5 py-1.5 rounded-lg border border-[#8B5CF6]/25"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-col min-w-0 leading-tight">
                                <span
                                  style={{ color: group.accentColor }}
                                  className="font-bold text-xs truncate"
                                >
                                  {formatHonestModelLabel(group.modelBadge, hasConfiguredExternalAiKeys)}
                                </span>
                                <span className="text-[10px] text-[#C4B5FD] truncate">
                                  {group.providerFamily} · {group.dimension}
                                </span>
                              </div>
                              <div className="flex flex-col items-end shrink-0 text-[10px] leading-tight tabular-nums">
                                <span className="font-bold text-white">
                                  {group.personaCount} Persona{group.personaCount === 1 ? '' : 's'}
                                </span>
                                <span className="text-[#A78BFA]">
                                  avg {group.avgLatencyMs}ms · p95 {group.avgP95Ms}ms
                                </span>
                              </div>
                            </div>
                            <div
                              data-testid={`persona-routing-model-group-cost-${group.modelId}`}
                              className="flex items-center justify-between gap-2 pt-1 border-t border-[#8B5CF6]/20 text-[10px] leading-tight tabular-nums"
                            >
                              <span className="text-[#E2E8F0]">
                                Cost per 1k tokens:{' '}
                                <strong className="text-[#00F59B] font-bold">
                                  {group.formattedCostPer1k}
                                </strong>
                                {group.personaCount > 1
                                  ? ` (${group.formattedGroupTotalCostPer1k} group)`
                                  : ''}
                              </span>
                              <span
                                style={{ color: group.efficiencyBadgeColor }}
                                className="font-bold"
                              >
                                Eff {group.efficiencyScore}% · {group.costTier}
                              </span>
                            </div>
                          </div>
                          <div className={`grid ${innerCols} gap-2 w-full`}>
                            <AnimatePresence mode="popLayout" initial={false}>
                              {group.personas.map((item, idx) =>
                                renderPersonaRoutingPill(item, gIdx * 2 + idx)
                              )}
                            </AnimatePresence>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </LayoutGroup>
              );
            })()}
          </div>
        </div>

        {/* 4. Real-Time D3.js Persona Model Activity Frequency Bar Chart */}
        <CouncilModelActivityD3Chart
          config={config}
          requestCounts={requestCounts}
          liveRunning={liveActivityStream}
          onToggleLive={() => setLiveActivityStream((v) => !v)}
          onTriggerBurst={handleTriggerActivityBurst}
        />

        {/* 5. D3.js Frontier Model Response Time Distribution Heatmap */}
        <CouncilLatencyHeatmapD3Chart config={config} />

        {/* 6. Real-Time Scrolling Persona 'YES/NO' Vote Decision Stream Log Feed */}
        <div
          data-testid="council-vote-stream-section"
          className="p-3.5 rounded-xl bg-[#080512]/95 border border-[#A855F7]/35 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#00F59B]" />
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-white flex items-center gap-2">
                  <span>REAL-TIME PERSONA MODEL &lsquo;YES/NO&rsquo; VOTE DECISION STREAM</span>
                  <span
                    data-testid="vote-stream-live-status"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono-num text-[10px] leading-tight font-bold ${
                      voteStreamRunning
                        ? 'bg-[#00F59B]/15 border border-[#00F59B]/45 text-[#00F59B]'
                        : 'bg-[#F59E0B]/15 border border-[#F59E0B]/45 text-[#F59E0B]'
                    }`}
                  >
                    <Radio className="w-2.5 h-2.5" />
                    {voteStreamRunning ? 'STREAMING LIVE' : 'STREAM PAUSED'}
                  </span>
                </div>
                <p className="text-[10px] text-[#A78BFA] font-mono-num">
                  Live evaluation engine feed streaming individual persona model YES/NO contract votes, post-fee edges, and calibration confidence as ticks arrive.
                </p>
              </div>
            </div>

            {/* Summary KPIs & Interactive Stream Controls */}
            <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[10px]">
              <span
                data-testid="vote-stream-yes-summary"
                className="px-2 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/40 text-[#00F59B] font-bold"
              >
                YES: {voteStreamSummary.yesCount} ({voteStreamSummary.yesPct}%)
              </span>
              <span
                data-testid="vote-stream-no-summary"
                className="px-2 py-0.5 rounded bg-[#FF3B5C]/15 border border-[#FF3B5C]/40 text-[#FF3B5C] font-bold"
              >
                NO: {voteStreamSummary.noCount} ({100 - voteStreamSummary.yesPct}%)
              </span>
              <span className="px-2 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/30 text-[#22D3EE]">
                Avg Eval: {voteStreamSummary.avgLatencyMs}ms
              </span>
            </div>
          </div>

          {/* Filter & Action Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 pb-1.5 border-b border-[#8B5CF6]/20 font-mono-num text-[10px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'YES', 'NO'] as const).map((filterOpt) => {
                const isSelected = voteFilter === filterOpt;
                return (
                  <button
                    key={filterOpt}
                    type="button"
                    data-testid={`vote-stream-filter-${filterOpt}`}
                    onClick={() => setVoteFilter(filterOpt)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      isSelected
                        ? filterOpt === 'YES'
                          ? 'bg-[#00F59B]/25 border border-[#00F59B] text-[#00F59B]'
                          : filterOpt === 'NO'
                            ? 'bg-[#FF3B5C]/25 border border-[#FF3B5C] text-[#FF3B5C]'
                            : 'bg-[#A855F7]/30 border border-[#A855F7] text-white'
                        : 'bg-[#120926] border border-[#8B5CF6]/25 text-[#A78BFA] hover:text-white'
                    }`}
                  >
                    {filterOpt === 'ALL' ? `ALL (${voteStreamEntries.length})` : `${filterOpt} ONLY`}
                  </button>
                );
              })}

              <select
                aria-label="Filter Vote Stream by Persona"
                data-testid="vote-stream-persona-filter"
                value={personaStreamFilter}
                onChange={(e) => setPersonaStreamFilter(e.target.value)}
                className="px-2 py-1 rounded-lg bg-[#120926] border border-[#8B5CF6]/35 text-[#E9D5FF] text-[10px] cursor-pointer"
              >
                <option value="ALL">ALL 7 PERSONAS</option>
                {COUNCIL_PERSONA_IDS.map((pid) => (
                  <option key={pid} value={pid}>
                    {pid}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="vote-stream-step-btn"
                onClick={handleStepVoteStreamOnce}
                className="px-2.5 py-1 rounded-lg bg-[#120926] hover:bg-[#1E1136] border border-[#A855F7]/50 text-[#E9D5FF] font-bold cursor-pointer transition-colors"
              >
                + Step Vote Tick
              </button>
              <button
                type="button"
                data-testid="vote-stream-autoscroll-btn"
                onClick={() => setAutoScrollStream((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition-colors ${
                  autoScrollStream
                    ? 'bg-[#22D3EE]/15 border-[#22D3EE]/50 text-[#22D3EE]'
                    : 'bg-[#120926] border-[#8B5CF6]/25 text-[#6D5B97]'
                }`}
              >
                Auto-Scroll: {autoScrollStream ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                data-testid="vote-stream-toggle-btn"
                onClick={() => setVoteStreamRunning((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition-colors ${
                  voteStreamRunning
                    ? 'bg-[#00F59B]/15 border-[#00F59B]/50 text-[#00F59B]'
                    : 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#F59E0B]'
                }`}
              >
                {voteStreamRunning ? '⏸ Pause Stream' : '▶ Resume Stream'}
              </button>
            </div>
          </div>

          {/* Scrolling Log Feed Container */}
          <div
            ref={voteStreamContainerRef}
            data-testid="council-vote-stream-feed"
            role="log"
            aria-live="polite"
            aria-label="Real-time persona model YES/NO vote decision stream"
            className="max-h-64 overflow-y-auto space-y-1.5 pr-1 font-mono-num"
          >
            {filteredVoteStreamEntries.map((entry) => {
              const isYes = entry.vote === 'YES';
              const confColor = getConfidenceColor(entry.confidenceScorePct);
              return (
                <div
                  key={entry.id}
                  data-testid="council-vote-stream-item"
                  data-vote={entry.vote}
                  data-persona={entry.personaId}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 transition-colors ${
                    entry.isArbiterGavel
                      ? 'bg-[#170C30]/95 border-[#A855F7]/55'
                      : 'bg-[#120926]/85 border-[#8B5CF6]/25 hover:border-[#A855F7]/45'
                  }`}
                >
                  {/* Left: Seq, Timestamp, Persona Badge, Routed Frontier Model */}
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-[10px] text-[#6D5B97]">
                      #{String(entry.seq).padStart(4, '0')}
                    </span>
                    <span className="text-[10px] text-[#A78BFA]">{entry.timestamp}</span>
                    <span className="inline-flex items-center gap-1.5 font-bold text-white min-w-[92px]">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: entry.personaColor }}
                      />
                      {entry.personaId}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7]/40 flex flex-col leading-tight">
                      <span className="text-[10px] text-[#E9D5FF] font-semibold">
                        {formatHonestModelLabel(entry.modelBadge, hasConfiguredExternalAiKeys)}
                      </span>
                      <span className="text-[10px] leading-tight text-[#A78BFA]/80 tabular-nums">
                        {entry.latencyMs}ms eval
                      </span>
                    </span>
                    <span className="text-[10px] text-[#22D3EE] font-semibold">
                      {entry.marketTicker} @ {entry.askPriceCents}¢
                    </span>
                  </div>

                  {/* Center/Right: YES/NO Vote Pill, Edge, Confidence Score, Latency & Rationale */}
                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    <span
                      data-testid={`stream-vote-badge-${entry.seq}`}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide ${
                        isYes
                          ? 'bg-[#00F59B]/20 border border-[#00F59B] text-[#00F59B]'
                          : 'bg-[#FF3B5C]/20 border border-[#FF3B5C] text-[#FF3B5C]'
                      }`}
                    >
                      {entry.vote}
                    </span>

                    <span
                      className={`text-[10px] font-bold min-w-[46px] text-right ${
                        entry.postFeeEdgeCents >= 0 ? 'text-[#00F59B]' : 'text-[#FF3B5C]'
                      }`}
                    >
                      {entry.postFeeEdgeCents >= 0 ? '+' : ''}
                      {entry.postFeeEdgeCents.toFixed(1)}¢
                    </span>

                    <span
                      className="px-1.5 py-0.5 rounded bg-[#080512] border border-[#8B5CF6]/25 text-[10px] font-bold"
                      style={{ color: confColor }}
                    >
                      Conf {entry.confidenceScorePct}% (σ²={entry.historicalVariance.toFixed(3)})
                    </span>

                    <span className="text-[10px] text-[#6D5B97] min-w-[38px] text-right">
                      {entry.latencyMs}ms
                    </span>

                    <span className="text-[10px] text-[#CBD5E1] max-w-[240px] truncate italic">
                      &ldquo;{entry.rationale}&rdquo;
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Telemetry Footer Strip & Live /api/council/evaluate Test Button */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center pt-1">
          <div className="lg:col-span-8 p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/25 font-mono-num text-xs grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="flex sm:flex-col justify-between">
              <span className="text-[#6D5B97] text-[10px] uppercase">Server Proxy Endpoint</span>
              <span className="text-[#00F59B] font-bold">/api/council/evaluate</span>
            </div>
            <div className="flex sm:flex-col justify-between">
              <span className="text-[#6D5B97] text-[10px] uppercase">Selected Model</span>
              <div className="flex flex-col leading-tight">
                <strong data-testid="selected-council-model-id" className="text-white">
                  {activeModel}
                </strong>
                <span
                  data-testid="selected-model-latency-ms"
                  className="text-[10px] leading-tight text-[#A78BFA]/80 tabular-nums mt-0.5"
                >
                  {hudLatency.activeModelMetric.currentLatencyMs}ms eval · p95 {hudLatency.activeModelMetric.p95Ms}ms
                </span>
              </div>
            </div>
            <div className="flex sm:flex-col justify-between">
              <span className="text-[#6D5B97] text-[10px] uppercase">Environment Key Status</span>
              <span className="text-[#00F59B] font-bold">● MANAGED ON SERVER</span>
            </div>
          </div>

          <div className="lg:col-span-4">
            <button
              type="button"
              data-testid="test-council-deliberation-btn"
              disabled={evalLoading}
              onClick={handleTestCouncilDeliberation}
              className="w-full py-3 px-4 rounded-xl font-mono-num text-xs font-bold bg-[#A855F7] hover:bg-[#9333EA] text-white shadow-[0_0_20px_rgba(168,85,247,0.45)] flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 text-[#FDE047]" />
              <span>
                {evalLoading ? 'Deliberating on Kalshi 15m...' : '⚡ Test Council Deliberation'}
              </span>
            </button>
          </div>
        </div>

        {/* Live /api/council/evaluate Response Panel */}
        {evalResult && (
          <div
            data-testid="council-evaluation-result"
            className="p-4 rounded-xl bg-[#080512]/95 border border-[#A855F7]/50 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#8B5CF6]/20 font-mono-num text-xs">
              <div>
                <span className="text-[#A78BFA]">LIVE DELIBERATION:</span>{' '}
                <strong className="text-white">{evalResult.marketTicker}</strong>{' '}
                <span className="text-[#6D5B97]">
                  (Ask {evalResult.askPriceCents}¢ · Fair {evalResult.fairProbPct}% · Post-Fee Edge{' '}
                  <strong className="text-[#00F59B]">+{evalResult.postFeeEdgeCents}¢</strong>)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/40 text-[#00F59B] text-[11px] font-bold">
                  Ensemble Conf: {evalResult.ensembleConfidencePct}% (σ²={evalResult.meanHistoricalVariance.toFixed(3)})
                </span>
                <span className="text-[11px] text-[#22D3EE]">{evalResult.latencyMs}ms RTT</span>
                <span
                  className={`px-2.5 py-0.5 rounded font-bold text-xs ${
                    evalResult.verdict === 'APPROVED'
                      ? 'bg-[#00F59B]/20 border border-[#00F59B] text-[#00F59B]'
                      : 'bg-[#FF3B5C]/20 border border-[#FF3B5C] text-[#FF3B5C]'
                  }`}
                >
                  [{evalResult.verdict} · {evalResult.yesCount} YES / {evalResult.noCount} NO]
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {evalResult.agents.map((ag) => {
                const agConfColor = getConfidenceColor(ag.confidenceScorePct);
                return (
                  <div
                    key={ag.personaId}
                    data-testid={`eval-agent-card-${ag.personaId}`}
                    className="p-2.5 rounded-lg bg-[#120926]/90 border border-[#8B5CF6]/25 space-y-1.5 font-mono-num text-xs"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: ag.color }}
                        />
                        {ag.personaId}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          ag.vote === 'YES'
                            ? 'bg-[#00F59B]/20 text-[#00F59B]'
                            : 'bg-[#FF3B5C]/20 text-[#FF3B5C]'
                        }`}
                      >
                        {ag.vote} ({ag.postFeeEdgeCents >= 0 ? '+' : ''}
                        {ag.postFeeEdgeCents}¢)
                      </span>
                    </div>
                    <div className="flex items-start justify-between text-[10px]">
                      <div className="flex flex-col leading-tight">
                        <span className="px-1.5 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7]/40 text-[#E9D5FF] font-semibold">
                          {formatHonestModelLabel(ag.modelBadge, hasConfiguredExternalAiKeys)}
                        </span>
                        <span
                          data-testid={`eval-agent-latency-${ag.personaId}`}
                          className="text-[10px] leading-tight text-[#A78BFA]/80 tabular-nums mt-0.5 pl-0.5"
                        >
                          {ag.evalLatencyMs ?? hudLatency.byPersona[ag.personaId]?.currentLatencyMs ?? 38}ms eval
                        </span>
                      </div>
                      <span className="text-[#6D5B97] truncate ml-1">{ag.dimension}</span>
                    </div>
                    <div
                      data-testid={`eval-agent-confidence-${ag.personaId}`}
                      className="flex items-center justify-between text-[10px] px-2 py-1 rounded bg-[#080512]/90 border border-[#8B5CF6]/20"
                    >
                      <span style={{ color: agConfColor }} className="font-bold">
                        Conf: {ag.confidenceScorePct}% ({ag.confidenceTier})
                      </span>
                      <span className="text-[#C4B5FD]">
                        σ²={ag.historicalVariance.toFixed(3)} · {getRealAgentAccuracyPct(ag.personaId)}% hit
                      </span>
                    </div>
                    <p className="text-[11px] text-[#CBD5E1] leading-snug">{ag.speech}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <ArmLiveConfirmModal
        open={armLiveModalOpen}
        kalshiVerified={kalshiConnected || telemetry.kalshiVerified}
        backendOnline={!safetyLock.isBackendOffline}
        onCancel={() => setArmLiveModalOpen(false)}
        onConfirmed={() => {
          setArmLiveModalOpen(false);
          onUpdateConfig((prev) => ({
            ...prev,
            kalshiEnv: 'prod',
            executionMode: 'live_armed',
          }));
          void setServerKalshiEnv('prod');
          telemetry.recordSessionEvent(
            '[SAFETY]',
            'WARN',
            'Operator passed 2-step ARM LIVE gate and armed Kalshi Production execution.'
          );
          emitGlobalToast({
            kind: 'warning',
            title: 'LIVE PRODUCTION ARMED',
            message: 'Kalshi Production execution armed. Every order still requires confirmation.',
            durationMs: 4200,
          });
        }}
      />
    </section>
  );
};


