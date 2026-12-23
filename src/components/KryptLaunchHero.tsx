import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExperienceMode } from '../simulation/engine';
import {
  LAUNCH_HERO_IDLE_THRESHOLDS_MS,
  LAUNCH_HERO_IDLE_WAKE_TRANSITION,
  LAUNCH_HERO_MOTION_TIMINGS,
  RIBBON_CARD_COUNT,
  RibbonTickerCard,
  buildLaunchHeroFloatingCards,
  computeIdleRobotChoreographyFrame,
  formatRobotChoreographyTransform,
  getLaunchHeroExitStyle,
  getSplineStageRevealStyle,
  scheduleAfterAnimationFrames,
} from '../utils/launchHeroMotion';
import {
  detectWebGlSupport,
  getNextDpadFocusIndex,
  shouldUseLowPowerHeroFallback,
} from '../utils/responsiveDeviceGuards';
import { Download } from 'lucide-react';
import { SceneErrorBoundary } from './SceneErrorBoundary';
import { useTelemetry } from '../context/TelemetryContext';
import { calcKalshiFeeCents } from '../utils/kalshiMath';
import { OPEN_ANDROID_MODAL_EVENT, PWAInstallButton } from './PWAInstallButton';
import { usePWAInstall } from '../hooks/usePWAInstall';

export type { RibbonTickerCard };

const SPLINE_RUNTIME_CDN_URL =
  'https://unpkg.com/@splinetool/runtime@1.9.82/build/runtime.js';

export const SPLINE_ROBOT_SCENE_URL =
  'https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode';

interface SplineRuntimeApplication {
  load: (url: string) => Promise<void>;
  setSize?: (width: number, height: number) => void;
  dispose?: () => void;
}

type SplineApplicationCtor = new (
  canvas: HTMLCanvasElement
) => SplineRuntimeApplication;

let splineRuntimeModulePromise: Promise<SplineApplicationCtor> | null = null;
function loadSplineRuntimeApplication(): Promise<SplineApplicationCtor> {
  if (!splineRuntimeModulePromise) {
    splineRuntimeModulePromise = import(
      /* @vite-ignore */ SPLINE_RUNTIME_CDN_URL
    ).then((mod: { Application?: SplineApplicationCtor }) => {
      if (!mod?.Application) {
        throw new Error('Spline runtime Application export missing');
      }
      return mod.Application;
    });
  }
  return splineRuntimeModulePromise;
}

const SplineViewerEmbed: React.FC<{
  scene: string;
  onLoad?: () => void;
  onError?: () => void;
  className?: string;
}> = ({ scene, onLoad, onError, className }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onLoadRef = useRef(onLoad);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onLoadRef.current = onLoad;
    onErrorRef.current = onError;
  }, [onLoad, onError]);

  useEffect(() => {
    let cancelled = false;
    let mounted = false;
    let app: SplineRuntimeApplication | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return undefined;

    const getMeasuredBounds = () => {
      const rect = host.getBoundingClientRect();
      return {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    };

    const mountSpline = async (initialW: number, initialH: number) => {
      if (mounted || cancelled) return;
      mounted = true;

      // Guarantee non-zero canvas pixel buffer BEFORE WebGL/Spline creates any framebuffer
      // so GL_INVALID_FRAMEBUFFER_OPERATION (Attachment has zero size) can NEVER occur.
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(300, Math.round(initialW * dpr));
      canvas.height = Math.max(300, Math.round(initialH * dpr));

      try {
        const Application = await loadSplineRuntimeApplication();
        if (cancelled) return;
        const instance = new Application(canvas);
        app = instance;

        // Filter only the harmless internal @splinetool/runtime scene schema migration log
        // ("updating from 114 to 115") while preserving all genuine runtime warnings.
        const origWarn = console.warn;
        console.warn = (...args: unknown[]) => {
          const msg = args
            .map((a) => String(a ?? ''))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (/^updating from \d+ to \d+$/i.test(msg)) {
            return;
          }
          origWarn.apply(console, args);
        };
        try {
          await instance.load(scene);
        } finally {
          console.warn = origWarn;
        }

        if (cancelled) {
          instance.dispose?.();
          return;
        }
        const settled = getMeasuredBounds();
        if (settled.width > 0 && settled.height > 0) {
          instance.setSize?.(settled.width, settled.height);
        }
        onLoadRef.current?.();
      } catch {
        if (!cancelled) {
          onErrorRef.current?.();
        }
      }
    };

    const tryMountOrResize = () => {
      if (cancelled) return;
      const bounds = getMeasuredBounds();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      if (!mounted) {
        void mountSpline(bounds.width, bounds.height);
      } else if (app) {
        app.setSize?.(bounds.width, bounds.height);
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        tryMountOrResize();
      });
      resizeObserver.observe(host);
    }

    // Attempt immediate mount when container already has non-zero layout bounds
    tryMountOrResize();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      resizeObserver = null;
      try {
        app?.dispose?.();
      } catch {
        /* ignore Spline dispose race */
      }
      app = null;
      try {
        const gl =
          canvas.getContext('webgl2') ||
          canvas.getContext('webgl') ||
          canvas.getContext('experimental-webgl');
        if (gl && 'getExtension' in gl) {
          (gl as WebGLRenderingContext)
            .getExtension('WEBGL_lose_context')
            ?.loseContext();
        }
      } catch {
        /* ignore WebGL context cleanup */
      }
    };
  }, [scene]);

  return (
    <div
      ref={hostRef}
      data-testid="krypt-spline-canvas-host"
      className={`min-h-[300px] min-w-[300px] flex-1 w-full h-full relative flex items-center justify-center touch-pan-y ${className || ''}`}
    >
      <canvas
        ref={canvasRef}
        data-testid="krypt-spline-canvas"
        aria-label="Interactive 3D Quorum Sentinel Robot Canvas"
        className="block w-full h-full touch-pan-y"
      />
    </div>
  );
};

export interface KryptLaunchHeroProps {
  initialMode: ExperienceMode;
  liveSummary?: {
    status?: 'syncing' | 'live' | 'snapshot';
    equityDollars?: string;
    winLossText?: string;
    realizedPnlText?: string;
    topTickers?: {
      ticker: string;
      priceCents: number;
      edgeCents: number;
      side?: 'YES' | 'NO';
      yesAskCents?: number;
      noAskCents?: number;
    }[];
  };
  onEnterApp: (selectedMode: ExperienceMode) => void;
}

interface ModeOptionConfig {
  id: ExperienceMode;
  label: string;
  tagline: string;
  accentHex: string;
  auraBackground: string;
  pillBorder: string;
  pillGlow: string;
  ctaRingClass: string;
}

const MODE_OPTIONS: readonly ModeOptionConfig[] = [
  {
    id: 'beginner',
    label: 'Beginner',
    tagline: 'Guided 1-click signals & safety presets',
    accentHex: '#10b981',
    auraBackground:
      'radial-gradient(ellipse 52% 48% at 50% 48%, rgba(16, 185, 129, 0.22) 0%, rgba(16, 185, 129, 0.07) 44%, rgba(5, 5, 5, 0) 74%)',
    pillBorder: 'rgba(16, 185, 129, 0.45)',
    pillGlow: '0 0 18px rgba(16, 185, 129, 0.22)',
    ctaRingClass:
      'ring-2 ring-[#10b981]/55 shadow-[0_0_24px_rgba(16,185,129,0.32),inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-1px_0_rgba(0,0,0,0.22)]',
  },
  {
    id: 'medium',
    label: 'Medium',
    tagline: 'Live cent spreads, edge math & Whale Copy',
    accentHex: '#06b6d4',
    auraBackground:
      'radial-gradient(ellipse 52% 48% at 50% 48%, rgba(6, 182, 212, 0.22) 0%, rgba(6, 182, 212, 0.07) 44%, rgba(5, 5, 5, 0) 74%)',
    pillBorder: 'rgba(6, 182, 212, 0.5)',
    pillGlow: '0 0 18px rgba(6, 182, 212, 0.24)',
    ctaRingClass:
      'ring-2 ring-[#06b6d4]/60 shadow-[0_0_24px_rgba(6,182,212,0.34),inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-1px_0_rgba(0,0,0,0.22)]',
  },
  {
    id: 'advanced',
    label: 'Advanced',
    tagline: 'Full quant terminal, VaR & 3D Agent Hub',
    accentHex: '#a855f7',
    auraBackground:
      'radial-gradient(ellipse 52% 48% at 50% 48%, rgba(168, 85, 247, 0.24) 0%, rgba(168, 85, 247, 0.08) 44%, rgba(5, 5, 5, 0) 74%)',
    pillBorder: 'rgba(168, 85, 247, 0.55)',
    pillGlow: '0 0 18px rgba(168, 85, 247, 0.28)',
    ctaRingClass:
      'ring-2 ring-[#a855f7]/65 shadow-[0_0_26px_rgba(168,85,247,0.36),inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-1px_0_rgba(0,0,0,0.22)]',
  },
];

export function useScrambleText(targetText: string): string {
  return targetText;
}

export const KryptLaunchHero: React.FC<KryptLaunchHeroProps> = ({
  initialMode = 'beginner',
  liveSummary: rawLiveSummary,
  onEnterApp,
}) => {
  const telemetry = useTelemetry();
  const {
    hideInstallTrigger,
    isAndroid,
    isIOS,
    playStoreUrl,
    appStoreUrl,
  } = usePWAInstall();
  const liveSummary = useMemo(() => {
    const reactiveEq = telemetry.equityUsd.toFixed(2);
    const reactiveWL = `${telemetry.settledWins}W/${telemetry.settledLosses}L`;
    const reactivePnl = `${telemetry.settledRealizedPnlUsd < 0 ? '-$' : '+$'}${Math.abs(
      telemetry.settledRealizedPnlUsd
    ).toFixed(2)} REALIZED`;
    const reactiveTickers = telemetry.markets.map((m) => {
      const side: 'YES' | 'NO' = m.yesAskCents >= 50 ? 'YES' : 'NO';
      const marketAskCents = side === 'YES' ? m.yesAskCents : m.noAskCents;
      const feeCents = calcKalshiFeeCents(marketAskCents, 1);
      const modelFairProbPct = Number(
        Math.min(98, Math.max(2, m.fairValueCents)).toFixed(1)
      );
      const canonicalEdgeCents = Number(
        (modelFairProbPct - marketAskCents - feeCents).toFixed(1)
      );
      return {
        ticker: m.seriesTicker,
        priceCents: marketAskCents,
        yesAskCents: m.yesAskCents,
        noAskCents: m.noAskCents,
        side,
        edgeCents: canonicalEdgeCents,
      };
    });
    return {
      status: telemetry.kalshiVerified
        ? ('live' as const)
        : rawLiveSummary?.status || ('snapshot' as const),
      equityDollars: reactiveEq,
      winLossText: reactiveWL,
      realizedPnlText: reactivePnl,
      topTickers:
        reactiveTickers.length >= 3
          ? reactiveTickers
          : rawLiveSummary?.topTickers,
    };
  }, [
    telemetry.kalshiVerified,
    telemetry.equityUsd,
    telemetry.settledWins,
    telemetry.settledLosses,
    telemetry.settledRealizedPnlUsd,
    telemetry.markets,
    rawLiveSummary,
  ]);
  const [selectedMode, setSelectedMode] = useState<ExperienceMode>(initialMode);
  const [splineReady, setSplineReady] = useState(false);
  const [entering, setEntering] = useState(false);
  const [syncTimedOut, setSyncTimedOut] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [webglSupported, setWebglSupported] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);
  const [idleStage, setIdleStage] = useState<0 | 1 | 2 | 3>(0);
  const [whisperIndex, setWhisperIndex] = useState(0);

  const enteringLockRef = useRef(false);
  const cancelRevealRafRef = useRef<(() => void) | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const modeBtnRefs = useRef<Record<ExperienceMode, HTMLButtonElement | null>>({
    beginner: null,
    medium: null,
    advanced: null,
  });
  const enterBtnRef = useRef<HTMLButtonElement | null>(null);
  const robotStageRef = useRef<HTMLDivElement | null>(null);
  const robotChoreoWrapRef = useRef<HTMLDivElement | null>(null);
  const visorGlowOverlayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq) {
      setPrefersReducedMotion(mq.matches);
      const handleChange = (evt: MediaQueryListEvent) => {
        setPrefersReducedMotion(evt.matches);
      };
      mq.addEventListener?.('change', handleChange);
      setWebglSupported(detectWebGlSupport());
      return () => {
        mq.removeEventListener?.('change', handleChange);
      };
    }
    setWebglSupported(detectWebGlSupport());
    return undefined;
  }, []);

  // 3-Stage Autonomous Idle Robot Sequence:
  // 15s Curious Market Inspection -> 35s Zero-G Patrol & Head-Bob -> 60s Curious Lean-In Easter Egg
  // Strictly ignores synthetic events (!e.isTrusted) so our own Spline head-tracking never cancels idle.
  useEffect(() => {
    if (typeof window === 'undefined' || entering) return undefined;

    let stage1Timer: number | null = null;
    let stage2Timer: number | null = null;
    let stage3Timer: number | null = null;

    const clearIdleTimers = () => {
      if (stage1Timer !== null) window.clearTimeout(stage1Timer);
      if (stage2Timer !== null) window.clearTimeout(stage2Timer);
      if (stage3Timer !== null) window.clearTimeout(stage3Timer);
      stage1Timer = null;
      stage2Timer = null;
      stage3Timer = null;
    };

    const scheduleIdleTimers = () => {
      clearIdleTimers();
      stage1Timer = window.setTimeout(
        () => setIdleStage(1),
        LAUNCH_HERO_IDLE_THRESHOLDS_MS.marketInspectionMs
      );
      stage2Timer = window.setTimeout(
        () => setIdleStage(2),
        LAUNCH_HERO_IDLE_THRESHOLDS_MS.zeroGPatrolMs
      );
      stage3Timer = window.setTimeout(
        () => setIdleStage(3),
        LAUNCH_HERO_IDLE_THRESHOLDS_MS.curiousLeanInMs
      );
    };

    const handleUserActivity = (e: Event) => {
      if (!e.isTrusted) return;
      setIdleStage((prev) => (prev === 0 ? prev : 0));
      scheduleIdleTimers();
    };

    scheduleIdleTimers();

    const events: (keyof WindowEventMap)[] = [
      'pointermove',
      'mousedown',
      'keydown',
      'touchstart',
      'wheel',
    ];
    for (const evtName of events) {
      window.addEventListener(evtName, handleUserActivity, { passive: true });
    }

    return () => {
      clearIdleTimers();
      for (const evtName of events) {
        window.removeEventListener(evtName, handleUserActivity);
      }
    };
  }, [entering]);

  // Autonomous 3D Robot Head-Tracking (synthetic PointerEvent) + GPU-only stage choreography rAF loop.
  // Disabled under prefers-reduced-motion; eases smoothly back to center (400ms) on trusted wake-up.
  useEffect(() => {
    const stageEl = robotStageRef.current;
    const choreoEl = robotChoreoWrapRef.current;
    const visorEl = visorGlowOverlayRef.current;

    if (typeof window === 'undefined' || !choreoEl) return undefined;

    if (idleStage === 0 || entering || prefersReducedMotion) {
      choreoEl.style.transition = prefersReducedMotion
        ? 'none'
        : LAUNCH_HERO_IDLE_WAKE_TRANSITION;
      choreoEl.style.transform = 'translate3d(0px, 0px, 0px) rotate(0deg) scale(1)';
      stageEl?.setAttribute('data-idle-choreo-phase', 'awake');
      if (visorEl) {
        visorEl.style.opacity = '0';
      }
      return undefined;
    }

    let rafId = 0;
    let cancelled = false;
    let startTimestamp: number | null = null;
    let lastPointerDispatchMs = -Infinity;
    let lastPhase = '';

    // Remove CSS transition while rAF drives frame-accurate GPU transform
    choreoEl.style.transition = 'none';
    choreoEl.style.willChange = 'transform';

    const tick = (nowTs: number) => {
      if (cancelled) return;
      if (startTimestamp === null) {
        startTimestamp = nowTs;
      }
      const elapsedSec = Math.max(0, (nowTs - startTimestamp) / 1000);
      const frame = computeIdleRobotChoreographyFrame(idleStage, elapsedSec);

      choreoEl.style.transform = formatRobotChoreographyTransform(frame);

      if (frame.phase !== lastPhase) {
        lastPhase = frame.phase;
        stageEl?.setAttribute('data-idle-choreo-phase', frame.phase);
      }
      if (visorEl) {
        visorEl.style.opacity = frame.visorGlow ? '1' : '0';
      }

      // Dispatch smooth synthetic PointerEvent onto Spline <canvas> (~30Hz) for real 3D head-tracking
      if (nowTs - lastPointerDispatchMs >= 33) {
        lastPointerDispatchMs = nowTs;
        const canvas = choreoEl.querySelector('canvas');
        if (canvas) {
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const clientX = rect.left + rect.width * frame.normX;
            const clientY = rect.top + rect.height * frame.normY;
            try {
              const syntheticEvent = new PointerEvent('pointermove', {
                clientX,
                clientY,
                bubbles: true,
                cancelable: false,
                pointerType: 'mouse',
              });
              canvas.dispatchEvent(syntheticEvent);
            } catch {
              // Fallback for environments where PointerEvent constructor is restricted
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [idleStage, entering, prefersReducedMotion]);

  // Rotate live telemetry & playful easter-egg whisper quips every 9s while in Stage 2 or Stage 3
  useEffect(() => {
    if (idleStage < 2 || entering) return undefined;
    setWhisperIndex(0);
    const rotId = window.setInterval(() => {
      setWhisperIndex((prev) => (prev + 1) % 6);
    }, 9_000);
    return () => window.clearInterval(rotId);
  }, [idleStage, entering]);

  const idleWhisperMessages = useMemo(() => {
    const btc = telemetry.marketsBySeries?.KXBTC15M || telemetry.markets[0];
    const eth = telemetry.marketsBySeries?.KXETH15M || telemetry.markets[1];
    const formatQuoteLine = (
      q: typeof btc,
      fallback: string,
      includeEdge: boolean
    ) => {
      if (!q) return fallback;
      const side: 'YES' | 'NO' = q.yesAskCents >= 50 ? 'YES' : 'NO';
      const askCents = side === 'YES' ? q.yesAskCents : q.noAskCents;
      const feeCents = calcKalshiFeeCents(askCents, 1);
      const fairProb = Number(Math.min(98, Math.max(2, q.fairValueCents)).toFixed(1));
      const edge = Number((fairProb - askCents - feeCents).toFixed(1));
      return includeEdge
        ? `${q.seriesTicker} · ${askCents}¢ ${side} · ${edge >= 0 ? '+' : ''}${edge.toFixed(1)}¢ net edge`
        : `${q.seriesTicker} · ${askCents}¢ ${side} · Band 25¢–68¢ active`;
    };
    const btcLine = formatQuoteLine(btc, 'KXBTC15M · Scanning 15m spread window', true);
    const ethLine = formatQuoteLine(eth, 'KXETH15M · Band 25¢–68¢ active', false);
    return [
      'Anyone there? 15m markets never sleep.',
      'Patrolling Kalshi orderbooks...',
      btcLine,
      `Council armed · 6 instincts · $0.50 floor locked`,
      `Equity $${telemetry.equityUsd.toFixed(2)} · ${telemetry.settledWins}W/${telemetry.settledLosses}L settled`,
      ethLine,
    ];
  }, [
    telemetry.marketsBySeries,
    telemetry.markets,
    telemetry.equityUsd,
    telemetry.settledWins,
    telemetry.settledLosses,
  ]);

  const useLowPowerFallback = shouldUseLowPowerHeroFallback({
    prefersReducedMotion,
    webglSupported,
    webglFailed,
  });

  useEffect(() => {
    return () => {
      cancelRevealRafRef.current?.();
      cancelRevealRafRef.current = null;
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  // Guard against staying on SYNCING TELEMETRY forever if no live summary arrives within 3s
  useEffect(() => {
    if (liveSummary?.status === 'live' || liveSummary?.status === 'snapshot') {
      setSyncTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setSyncTimedOut(true);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [liveSummary?.status]);

  // Wait 2 animation frames after Spline loads so WebGL shaders and initial camera
  // settle completely offscreen before revealing with a GPU-only opacity + transform ease.
  const handleSplineLoad = useCallback(() => {
    cancelRevealRafRef.current?.();
    cancelRevealRafRef.current = scheduleAfterAnimationFrames(
      LAUNCH_HERO_MOTION_TIMINGS.splineSettleFrames,
      () => {
        setSplineReady(true);
      }
    );
  }, []);

  // 8 pure-CSS margin-framed Kalshi 15m crypto cards (zero JS rAF, zero mousemove state)
  const floatingCards = useMemo(
    () => buildLaunchHeroFloatingCards(liveSummary?.topTickers, RIBBON_CARD_COUNT),
    [liveSummary?.topTickers]
  );

  const hasLiveSummaryData = Boolean(
    liveSummary?.winLossText || liveSummary?.realizedPnlText || liveSummary?.equityDollars
  );
  const isVerifiedLive = liveSummary?.status === 'live' && hasLiveSummaryData;
  const isSnapshotStandby =
    liveSummary?.status === 'snapshot' ||
    syncTimedOut ||
    (liveSummary !== undefined && liveSummary.status !== 'syncing' && !isVerifiedLive);

  const headerStatsText = isVerifiedLive
    ? `${liveSummary?.winLossText || '--'} · ${liveSummary?.realizedPnlText || '-- REALIZED'} · EQUITY ${
        liveSummary?.equityDollars ? `$${liveSummary.equityDollars}` : '--'
      }`
    : null;

  const handleTriggerEnter = useCallback(
    (modeToEnter: ExperienceMode = selectedMode) => {
      if (enteringLockRef.current) return;
      enteringLockRef.current = true;
      setEntering(true);
      try {
        window.sessionStorage.setItem('quorum_hero_dismissed', '1');
        window.sessionStorage.setItem('quorum_intro_seen', '1');
        window.sessionStorage.setItem('krypt_intro_seen', '1');
      } catch {
        /* ignore storage restrictions */
      }

      const exitDelay = prefersReducedMotion ? 0 : LAUNCH_HERO_MOTION_TIMINGS.heroExitMs;
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        onEnterApp(modeToEnter);
      }, exitDelay);
    },
    [onEnterApp, prefersReducedMotion, selectedMode]
  );

  // Google TV Remote / D-Pad & Keyboard Navigation across Launch Hero controls
  const handleHeroKeyDown = useCallback(
    (evt: React.KeyboardEvent<HTMLDivElement>) => {
      if (entering) return;
      if (evt.key === 'ArrowLeft' || evt.key === 'ArrowRight') {
        evt.preventDefault();
        const curIdx = MODE_OPTIONS.findIndex((opt) => opt.id === selectedMode);
        const nextIdx = getNextDpadFocusIndex(
          curIdx,
          MODE_OPTIONS.length,
          evt.key === 'ArrowRight' ? 'next' : 'prev'
        );
        const nextOption = MODE_OPTIONS[nextIdx];
        if (nextOption) {
          setSelectedMode(nextOption.id);
          modeBtnRefs.current[nextOption.id]?.focus();
        }
      } else if (evt.key === 'ArrowDown') {
        evt.preventDefault();
        enterBtnRef.current?.focus();
      } else if (evt.key === 'ArrowUp') {
        evt.preventDefault();
        modeBtnRefs.current[selectedMode]?.focus();
      } else if (
        evt.key === 'Enter' &&
        document.activeElement === evt.currentTarget
      ) {
        evt.preventDefault();
        handleTriggerEnter(selectedMode);
      }
    },
    [entering, handleTriggerEnter, selectedMode]
  );

  const heroExitStyle = useMemo(() => getLaunchHeroExitStyle(entering), [entering]);
  const splineRevealStyle = useMemo(
    () => getSplineStageRevealStyle(splineReady || useLowPowerFallback),
    [splineReady, useLowPowerFallback]
  );

  return (
    <div
      data-testid="krypt-launch-hero"
      data-selected-mode={selectedMode}
      data-idle-stage={idleStage}
      data-spline-ready={splineReady || useLowPowerFallback ? 'true' : 'false'}
      data-low-power-fallback={useLowPowerFallback ? 'true' : 'false'}
      data-exiting={entering ? 'true' : 'false'}
      data-warping={entering ? 'true' : 'false'}
      tabIndex={-1}
      onKeyDown={handleHeroKeyDown}
      style={heroExitStyle}
      className="fixed inset-0 z-[180] h-[100dvh] w-full max-w-[100vw] bg-[#050807] text-[#F5F5F3] overflow-hidden select-none touch-pan-y"
    >
      {/* 1. Subtle Top Studio Spotlight Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background:
            'radial-gradient(ellipse 56% 42% at 50% 8%, rgba(255, 255, 255, 0.11) 0%, rgba(16, 185, 129, 0.06) 34%, rgba(5, 5, 5, 0) 72%)',
        }}
      />

      {/* 1b. GPU-Composited Mode-Synced Ambient Radial Aura Behind 3D Spline Robot (opacity-only, zero canvas reflow) */}
      <div
        aria-hidden="true"
        data-testid="launch-hero-mode-aura"
        data-mode={selectedMode}
        data-breathing={idleStage === 3 ? 'true' : 'false'}
        data-accent-hex={
          (MODE_OPTIONS.find((opt) => opt.id === selectedMode) || MODE_OPTIONS[0]).accentHex
        }
        className={`pointer-events-none absolute inset-0 z-[2] transition-opacity duration-300 ${
          idleStage === 3 && !prefersReducedMotion ? 'quorum-hero-aura-breathe' : ''
        }`}
      >
        {MODE_OPTIONS.map((opt) => {
          const isCurrent = selectedMode === opt.id;
          return (
            <div
              key={opt.id}
              data-testid={`launch-hero-aura-${opt.id}`}
              style={{
                background: opt.auraBackground,
                opacity: isCurrent ? 1 : 0,
                transform: isCurrent ? 'scale(1)' : 'scale(0.96)',
                transition: prefersReducedMotion
                  ? 'none'
                  : 'opacity 420ms cubic-bezier(0.22, 1, 0.36, 1), transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                willChange: 'opacity, transform',
              }}
              className="pointer-events-none absolute inset-0"
            />
          );
        })}
      </div>

      {/* 2. Elevated Metallic Display Wordmark Positioned Cleanly Below Header */}
      <div
        aria-hidden="true"
        data-testid="krypt-launch-wordmark-wrap"
        style={{ top: 'env(safe-area-inset-top, 0px)' }}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[4] flex items-start justify-center pt-16 sm:pt-14 2xl:pt-20 px-3 sm:px-4 overflow-hidden"
      >
        <div
          data-testid="krypt-launch-metallic-title"
          className="text-[clamp(2rem,8.5vw,6rem)] 2xl:text-[clamp(4.5rem,6vw,7rem)] font-extrabold tracking-[-0.03em] leading-none uppercase whitespace-nowrap"
          style={{
            fontFamily: "'Plus Jakarta Sans', 'Space Grotesk', sans-serif",
            backgroundImage:
              'linear-gradient(180deg, rgba(255, 255, 255, 0.92) 0%, rgba(226, 232, 240, 0.72) 45%, rgba(160, 170, 184, 0.44) 62%, rgba(208, 216, 228, 0.56) 100%)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            color: 'transparent',
          }}
        >
          QUORUM
        </div>
      </div>

      {/* 3. Real Interactive 3D Spline Robot (ALWAYS visible on load) OR Low-Power / Reduced-Motion Emblem */}
      <div
        ref={robotStageRef}
        data-testid="krypt-launch-spline-stage"
        data-spline-ready={splineReady || useLowPowerFallback ? 'true' : 'false'}
        data-idle-choreo-phase="awake"
        aria-label="Interactive 3D Quorum Sentinel Robot"
        style={useLowPowerFallback ? splineRevealStyle : undefined}
        className="absolute inset-0 z-[10] flex flex-col items-center justify-center opacity-100 touch-pan-y"
      >
        {useLowPowerFallback ? (
          <div
            ref={robotChoreoWrapRef}
            data-testid="krypt-launch-low-power-fallback"
            className="krypt-launch-spline-inner flex flex-col items-center justify-center gap-4 px-6 text-center max-w-md touch-pan-y"
          >
            <div className="relative w-32 h-32 sm:w-44 sm:h-44 rounded-3xl bg-[#10100F] border border-[#242422] flex items-center justify-center shadow-[0_24px_60px_rgba(0,0,0,0.8)]">
              <svg
                viewBox="0 0 64 64"
                className="w-20 h-20 sm:w-28 sm:h-28"
                role="img"
                aria-label="QUORUM Geometric Crest"
              >
                <defs>
                  <linearGradient id="quorumHeroFallbackGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#10B981" />
                    <stop offset="100%" stopColor="#34D399" />
                  </linearGradient>
                </defs>
                <circle
                  cx="31"
                  cy="30"
                  r="16"
                  fill="none"
                  stroke="url(#quorumHeroFallbackGrad)"
                  strokeWidth="5.5"
                />
                <path
                  d="M39.5 38.5 L50 49"
                  stroke="#F5F5F3"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <p className="font-mono-num text-xs text-[#A1A09A] tracking-wide">
              6-Agent Kalshi 15m Quant Terminal · Low-Power Display Mode
            </p>
          </div>
        ) : (
          <div
            ref={robotChoreoWrapRef}
            data-testid="krypt-launch-spline-fullbleed"
            style={{
              transform: 'translate3d(0px, 0px, 0px) rotate(0deg) scale(1)',
              willChange: 'transform',
            }}
            className="krypt-launch-spline-inner absolute inset-0 min-h-[300px] w-full h-full flex items-center justify-center touch-pan-y"
          >
            {!entering && (
              <SceneErrorBoundary
                sceneName="3D Launch Robot"
                compact
              >
                <Suspense fallback={null}>
                  <SplineViewerEmbed
                    scene={SPLINE_ROBOT_SCENE_URL}
                    onLoad={handleSplineLoad}
                    onError={() => setWebglFailed(true)}
                    className="w-full h-full"
                  />
                </Suspense>
              </SceneErrorBoundary>
            )}
          </div>
        )}

        {/* Stage 3 Curious Lean-In Subtle Visor Scan Glow Overlay (GPU opacity-only) */}
        <div
          ref={visorGlowOverlayRef}
          aria-hidden="true"
          data-testid="launch-hero-idle-visor-glow"
          style={{
            opacity: 0,
            transition: prefersReducedMotion ? 'none' : 'opacity 480ms cubic-bezier(0.22, 1, 0.36, 1)',
            background:
              'radial-gradient(circle 190px at 50% 34%, rgba(16, 185, 129, 0.22) 0%, rgba(6, 182, 212, 0.12) 45%, rgba(5, 8, 7, 0) 75%)',
          }}
          className="pointer-events-none absolute inset-0 z-[11]"
        />

        {/* Smooth Lower-Edge Robot Stage Vignette Fade (eliminates hard crop line on wide desktop/PWA windows) */}
        <div
          aria-hidden="true"
          data-testid="krypt-launch-robot-bottom-vignette"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-48 sm:h-64 lg:h-80 z-[12] bg-gradient-to-t from-[#050807] via-[#050807]/60 to-transparent"
        />
      </div>

      {/* 3a. Stage 1+ GPU-Only Holographic Scan Sweep Overlay (never touches Spline canvas) */}
      <div
        aria-hidden="true"
        data-testid="launch-hero-idle-scan-sweep"
        data-active={idleStage >= 1 ? 'true' : 'false'}
        style={{
          opacity: idleStage >= 1 ? 1 : 0,
          transition: prefersReducedMotion ? 'none' : 'opacity 300ms ease',
        }}
        className="pointer-events-none absolute inset-0 z-[11] overflow-hidden"
      >
        <div
          className={`w-full h-28 ${
            idleStage >= 1 && !prefersReducedMotion ? 'quorum-hero-scan-sweep' : 'opacity-0'
          }`}
          style={{
            background: `linear-gradient(180deg, rgba(16,185,129,0) 0%, ${
              selectedMode === 'advanced'
                ? 'rgba(168,85,247,0.16)'
                : selectedMode === 'medium'
                  ? 'rgba(6,182,212,0.16)'
                  : 'rgba(16,185,129,0.16)'
            } 50%, rgba(16,185,129,0) 100%)`,
          }}
        />
      </div>

      {/* 3a-2. Stage 2+ Translucent Telemetry Whisper Chip (below header on mobile <640px, beside robot on sm+) */}
      <div
        data-testid="launch-hero-idle-whisper-anchor"
        className="pointer-events-none absolute inset-x-4 top-[106px] mt-[env(safe-area-inset-top,0px)] sm:mt-0 flex justify-center sm:inset-x-auto sm:right-8 lg:right-[18%] sm:top-[42%] sm:block z-[18]"
      >
        <div
          data-testid="launch-hero-idle-whisper"
          data-active={idleStage >= 2 ? 'true' : 'false'}
          aria-live="polite"
          style={{
            opacity: idleStage >= 2 ? 1 : 0,
            transform: idleStage >= 2 ? 'translate3d(0, 0, 0)' : 'translate3d(0, 8px, 0)',
            transition: prefersReducedMotion
              ? 'none'
              : 'opacity 300ms cubic-bezier(0.22, 1, 0.36, 1), transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: 'opacity, transform',
          }}
          className="w-full max-w-[296px] sm:w-auto sm:max-w-[228px] rounded-xl bg-[#0D1311]/90 border border-[#24302C] px-3 py-2 shadow-[0_12px_30px_rgba(0,0,0,0.6)]"
        >
          <div className="flex items-center gap-1.5 font-mono-num text-[10px] uppercase tracking-wider text-[#A1A09A] mb-0.5">
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{
                backgroundColor:
                  (MODE_OPTIONS.find((opt) => opt.id === selectedMode) || MODE_OPTIONS[0]).accentHex,
              }}
            />
            <span>SENTINEL TELEMETRY</span>
          </div>
          <div
            data-testid="launch-hero-idle-whisper-text"
            className="font-mono-num text-[11px] text-[#F5F5F3] leading-snug"
          >
            {idleWhisperMessages[whisperIndex % idleWhisperMessages.length]}
          </div>
        </div>
      </div>

      {/* 3b. Seamless Top & Bottom Vignette Gradient Fades Behind Header & Pill Dock */}
      <div
        aria-hidden="true"
        data-testid="krypt-launch-top-scrim"
        className="pointer-events-none absolute inset-x-0 top-0 h-24 sm:h-28 z-[12] bg-gradient-to-b from-[#050807]/80 via-[#050807]/30 to-transparent"
      />
      <div
        aria-hidden="true"
        data-testid="krypt-launch-bottom-scrim"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 sm:h-72 lg:h-80 z-[12] bg-gradient-to-t from-[#050807] via-[#050807]/60 to-transparent"
      />

      {/* 4. Pure-CSS Floating Kalshi 15m Cards Framed on Outer Left & Right Margins (md+, capped at 1840px on 4K/TV) */}
      <div
        data-testid="krypt-launch-ribbon"
        aria-label="Live 15-Minute Crypto Markets"
        className="pointer-events-none hidden md:block absolute inset-0 z-[15] overflow-hidden"
      >
        <div className="relative w-full h-full max-w-[1840px] mx-auto">
          {floatingCards.map((card, idx) => {
            const edgeBadgeClass =
              card.edgeTone === 'qualified'
                ? 'text-[#10B981]'
                : card.edgeTone === 'out_of_band'
                  ? 'text-amber-400/80'
                  : 'text-[#94A3B8]';
            const cardBorderClass =
              card.edgeTone === 'qualified'
                ? 'border-[#10B981]/30'
                : card.edgeTone === 'out_of_band'
                  ? 'border-amber-500/25 opacity-90'
                  : 'border-[#242422] opacity-85';
            return (
              <div
                key={card.id}
                data-testid={`krypt-launch-ribbon-card-${idx}`}
                data-ticker={card.ticker}
                data-side={card.side}
                data-price-cents={card.priceCents}
                data-edge-cents={card.edgeCents.toFixed(1)}
                data-qualified={card.qualifies ? 'true' : 'false'}
                data-edge-tone={card.edgeTone}
                className={`pointer-events-none absolute w-[136px] lg:w-[158px] 2xl:w-[184px] rounded-xl px-3 lg:px-3.5 py-2.5 flex flex-col justify-between gap-2 bg-[#141413]/95 border shadow-[0_12px_28px_rgba(0,0,0,0.65)] ${cardBorderClass} ${
                  prefersReducedMotion ? '' : card.animClass
                }`}
                style={{
                  top: `${card.topPct}%`,
                  ...(card.column === 'left'
                    ? { left: `${card.insetPct}%` }
                    : { right: `${card.insetPct}%` }),
                  animationDelay: `${card.delaySec}s`,
                }}
              >
                <div className="flex items-center justify-between gap-1.5 lg:gap-2">
                  <span className="font-mono-num text-[10px] lg:text-[11px] 2xl:text-xs font-semibold tracking-wide text-[#F5F5F3] truncate">
                    {card.ticker}
                  </span>
                  <span
                    data-testid={`krypt-launch-ribbon-edge-${idx}`}
                    className={`shrink-0 font-mono-num text-[10px] lg:text-[11px] 2xl:text-xs font-semibold tabular-nums ${edgeBadgeClass}`}
                  >
                    {card.edgeCents >= 0 ? '+' : ''}
                    {card.edgeCents.toFixed(1)}¢
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-1.5 lg:gap-2">
                  <span className="font-mono-num text-[18px] lg:text-[20px] 2xl:text-2xl font-bold leading-none tracking-tight text-[#F5F5F3] tabular-nums">
                    {card.priceCents}¢
                  </span>
                  <span className="font-mono-num text-[10px] 2xl:text-[11px] font-medium tracking-wide text-[#A1A09A] whitespace-nowrap">
                    {card.side} · {card.windowLabel}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Responsive Top Telemetry Strip (Wraps Cleanly at 320px–360px, Overscan-Safe on TV/4K) */}
      <header
        data-testid="krypt-launch-header"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingLeft: 'env(safe-area-inset-left, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)',
        }}
        className="pointer-events-none absolute top-0 inset-x-0 z-20"
      >
        <div className="w-full max-w-[1840px] mx-auto flex flex-wrap items-center justify-between gap-1.5 sm:gap-3 px-3 sm:px-6 2xl:px-10 pt-3 sm:pt-4 2xl:pt-6 text-[10px] sm:text-xs">
          <span
            data-testid="krypt-launch-scramble-title"
            className="font-mono-num text-[10px] sm:text-[11px] 2xl:text-sm font-semibold tracking-[0.06em] sm:tracking-[0.08em] text-[#D4D4D0] whitespace-nowrap shrink-0"
          >
            KALSHI QUANT · ALPHA
          </span>

          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0 max-w-full">
            {!hideInstallTrigger && (
              <button
                type="button"
                data-testid="launch-hero-download-btn"
                title="Download QUORUM on Google Play & iOS"
                onClick={() => {
                  if (typeof window === 'undefined') return;
                  if (isAndroid && playStoreUrl) {
                    window.open(playStoreUrl, '_blank', 'noopener,noreferrer');
                  } else if (isIOS && appStoreUrl) {
                    window.open(appStoreUrl, '_blank', 'noopener,noreferrer');
                  } else {
                    window.dispatchEvent(new CustomEvent(OPEN_ANDROID_MODAL_EVENT));
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#10B981]/15 hover:bg-[#10B981]/25 border border-[#10B981]/45 font-mono-num text-[10px] sm:text-[11px] 2xl:text-xs font-semibold tracking-wide text-[#34D399] hover:text-[#ECFDF5] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Download className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">Download</span>
                <span className="hidden sm:inline">Download App</span>
              </button>
            )}

            {idleStage === 3 ? (
              <span
                data-testid="krypt-launch-scramble-stats"
                data-telemetry-state="idle-standby"
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#141413]/90 border border-[#A855F7]/45 font-mono-num text-[10px] sm:text-[11px] 2xl:text-xs font-medium tracking-wide text-[#E9D5FF] whitespace-nowrap shrink-0 max-w-full truncate transition-opacity duration-300"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#A855F7] animate-pulse shrink-0" aria-hidden="true" />
                <span className="truncate">STANDBY WATCH · MOVE TO WAKE</span>
              </span>
            ) : idleStage >= 1 ? (
              <span
                data-testid="krypt-launch-scramble-stats"
                data-telemetry-state="idle-scanning"
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#141413]/90 border border-[#06B6D4]/45 font-mono-num text-[10px] sm:text-[11px] 2xl:text-xs font-medium tracking-wide text-[#67E8F9] whitespace-nowrap shrink-0 max-w-full truncate transition-opacity duration-300"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#06B6D4] animate-pulse shrink-0" aria-hidden="true" />
                <span className="truncate">SCANNING 15M MARKETS...</span>
              </span>
            ) : headerStatsText ? (
              <span
                data-testid="krypt-launch-scramble-stats"
                data-telemetry-state="live"
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#141413]/85 border border-[#10B981]/35 font-mono-num text-[10px] sm:text-[11px] 2xl:text-xs font-medium tracking-wide text-[#D4D4D0] whitespace-nowrap shrink-0 tabular-nums max-w-[48vw] sm:max-w-[50vw] truncate"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
                <span className="truncate">{headerStatsText}</span>
              </span>
            ) : isSnapshotStandby ? (
              <span
                data-testid="krypt-launch-scramble-stats"
                data-telemetry-state="snapshot"
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#141413]/90 border border-[#F59E0B]/35 font-mono-num text-[10px] sm:text-[11px] 2xl:text-xs font-medium tracking-wide text-[#FBBF24] whitespace-nowrap shrink-0 max-w-full truncate"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" aria-hidden="true" />
                <span className="truncate">SNAPSHOT · STANDBY</span>
              </span>
            ) : (
              <span
                data-testid="krypt-launch-scramble-stats"
                data-telemetry-state="syncing"
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#141413]/85 border border-[#242422] font-mono-num text-[10px] sm:text-[11px] 2xl:text-xs font-medium tracking-wide text-[#C8C7C0] whitespace-nowrap shrink-0 max-w-full truncate"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] animate-pulse shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">SYNCING TELEMETRY</span>
              </span>
            )}
          </div>
        </div>
      </header>

      {/* 6. Responsive Floating Bottom Dock: Tagline + Sliding Pill Mode Selector + Synced CTA */}
      <div
        data-testid="krypt-launch-dock-wrapper"
        className="pointer-events-none fixed bottom-4 sm:bottom-6 2xl:bottom-10 inset-x-0 z-30 flex flex-col items-center gap-2 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] sm:pl-[max(1rem,env(safe-area-inset-left,0px))] sm:pr-[max(1rem,env(safe-area-inset-right,0px))] pb-[env(safe-area-inset-bottom,0px)]"
      >
        {/* Mode tagline: wraps/scales cleanly on narrow mobile so it never truncates with "..." */}
        <div
          data-testid="launch-hero-mode-tagline"
          data-mode={selectedMode}
          aria-live="polite"
          className="pointer-events-none grid w-full max-w-[340px] sm:max-w-md px-2"
        >
          {MODE_OPTIONS.map((opt) => {
            const active = selectedMode === opt.id;
            return (
              <span
                key={opt.id}
                aria-hidden={!active}
                data-active={active ? 'true' : 'false'}
                style={{
                  gridArea: '1 / 1',
                  opacity: active ? 1 : 0,
                  transform: active
                    ? 'translate3d(0, 0, 0)'
                    : prefersReducedMotion
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(0, 6px, 0)',
                  transition: prefersReducedMotion
                    ? 'none'
                    : 'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                  willChange: 'opacity, transform',
                }}
                className="block w-full font-mono-num text-[10.5px] sm:text-xs text-[#D4D4D0] tracking-wide leading-snug text-center text-balance"
              >
                <span
                  aria-hidden="true"
                  data-testid={`launch-hero-tagline-dot-${opt.id}`}
                  className="inline-block w-1.5 h-1.5 rounded-full mr-2 align-middle -translate-y-[0.5px]"
                  style={{ backgroundColor: opt.accentHex }}
                />
                {opt.tagline}
              </span>
            );
          })}
        </div>

        {(() => {
          const selectedIdx = Math.max(
            0,
            MODE_OPTIONS.findIndex((opt) => opt.id === selectedMode)
          );
          const activeConfig = MODE_OPTIONS[selectedIdx] || MODE_OPTIONS[0];
          return (
            <div
              data-testid="krypt-launch-bottom-dock"
              className="pointer-events-auto flex flex-col md:inline-flex md:flex-row items-stretch md:items-center gap-2 p-2.5 md:p-1.5 rounded-2xl md:rounded-full bg-[#141413]/95 border border-[#242422] shadow-[0_20px_50px_rgba(0,0,0,0.85)] w-full max-w-md md:w-auto md:max-w-[96vw]"
            >
              <div
                role="group"
                aria-label="Experience mode"
                data-testid="launch-hero-mode-group"
                className="relative grid grid-cols-3 items-center p-1 rounded-xl md:rounded-full bg-[#0D0D0C] border border-[#242422] w-full md:w-[294px] 2xl:w-[336px] shrink-0 whitespace-nowrap"
              >
                {/* GPU-composited sliding highlight pill (transform: translateX only) */}
                <div
                  aria-hidden="true"
                  data-testid="launch-hero-sliding-pill"
                  data-mode-index={selectedIdx}
                  style={{
                    width: 'calc((100% - 8px) / 3)',
                    transform: `translate3d(${selectedIdx * 100}%, 0, 0)`,
                    borderColor: activeConfig.pillBorder,
                    boxShadow: activeConfig.pillGlow,
                    transition: prefersReducedMotion
                      ? 'none'
                      : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), border-color 240ms ease, box-shadow 240ms ease',
                    willChange: 'transform',
                  }}
                  className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg md:rounded-full bg-[#242422] border"
                />

                {MODE_OPTIONS.map((option) => {
                  const active = selectedMode === option.id;
                  return (
                    <button
                      key={option.id}
                      ref={(el) => {
                        modeBtnRefs.current[option.id] = el;
                      }}
                      type="button"
                      data-testid={`launch-hero-mode-${option.id}`}
                      aria-pressed={active}
                      disabled={entering}
                      onClick={() => setSelectedMode(option.id)}
                      className={`relative z-[1] inline-flex items-center justify-center min-h-[44px] md:min-h-[38px] 2xl:min-h-[44px] px-2 md:px-3.5 2xl:px-4 py-2 rounded-lg md:rounded-full text-xs 2xl:text-sm font-medium tracking-wide whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                        active
                          ? 'text-[#F5F5F3] font-semibold'
                          : 'text-[#C8C7C0] hover:text-[#F5F5F3]'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <button
                ref={enterBtnRef}
                type="button"
                data-testid="launch-hero-enter-btn"
                data-accent-mode={selectedMode}
                data-standby-glow={idleStage === 3 ? 'true' : 'false'}
                disabled={entering}
                onClick={() => handleTriggerEnter(selectedMode)}
                className={`relative inline-flex items-center justify-center gap-1.5 w-full md:w-auto min-h-[44px] md:min-h-[38px] 2xl:min-h-[44px] px-4 md:px-5 2xl:px-6 py-2.5 md:py-2 rounded-xl md:rounded-full bg-[#10B981] hover:bg-[#059669] text-[#04120a] text-xs 2xl:text-sm font-bold tracking-wide whitespace-nowrap shrink-0 active:scale-[0.98] transition-[background-color,box-shadow,transform] duration-300 cursor-pointer ${activeConfig.ctaRingClass}`}
              >
                {/* Stage 3 soft glow ring overlay (GPU opacity-only) */}
                <span
                  aria-hidden="true"
                  data-testid="launch-hero-cta-standby-ring"
                  style={{
                    opacity: idleStage === 3 ? 1 : 0,
                    transition: prefersReducedMotion ? 'none' : 'opacity 300ms ease',
                  }}
                  className="pointer-events-none absolute -inset-1 rounded-xl md:rounded-full ring-2 ring-[#34D399]/75 shadow-[0_0_28px_rgba(52,211,153,0.55)]"
                />
                {entering ? (
                  <span>Entering...</span>
                ) : (
                  <>
                    <span>Enter Dashboard</span>
                    <span aria-hidden="true" className="leading-none">
                      →
                    </span>
                  </>
                )}
              </button>
            </div>
          );
        })()}
      </div>
      <PWAInstallButton mode="modal-only" />
    </div>
  );
};
