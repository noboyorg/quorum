export const CANONICAL_LAUNCH_BAND_MIN_CENTS = 25;
export const CANONICAL_LAUNCH_BAND_MAX_CENTS = 68;
export const CANONICAL_LAUNCH_MIN_EDGE_CENTS = 3.5;

export type LaunchCardEdgeTone = 'qualified' | 'subthreshold' | 'out_of_band';

export interface RibbonTickerCard {
  id: string;
  ticker: string;
  priceCents: number;
  edgeCents: number;
  side: 'YES' | 'NO';
  windowLabel: string;
  inPriceBand: boolean;
  meetsEdgeGate: boolean;
  qualifies: boolean;
  edgeTone: LaunchCardEdgeTone;
}

export interface LiveTickerSeed {
  ticker: string;
  priceCents: number;
  edgeCents: number;
  side?: 'YES' | 'NO';
  yesAskCents?: number;
  noAskCents?: number;
}

export interface FloatingHeroCardSlot extends RibbonTickerCard {
  column: 'left' | 'right';
  topPct: number;
  insetPct: number;
  animClass: 'krypt-hero-float-a' | 'krypt-hero-float-b';
  delaySec: number;
}

export const RIBBON_CARD_COUNT = 5;

export const DEFAULT_RIBBON_CARDS: readonly Omit<
  RibbonTickerCard,
  'id' | 'inPriceBand' | 'meetsEdgeGate' | 'qualifies' | 'edgeTone'
>[] = [
  { ticker: 'KXBTC15M', priceCents: 64, edgeCents: 4.4, side: 'YES', windowLabel: '15M' },
  { ticker: 'KXETH15M', priceCents: 58, edgeCents: 3.9, side: 'YES', windowLabel: '15M' },
  { ticker: 'KXSOL15M', priceCents: 65, edgeCents: 4.6, side: 'YES', windowLabel: '15M' },
  { ticker: 'KXDOGE15M', priceCents: 50, edgeCents: 3.7, side: 'YES', windowLabel: '15M' },
  { ticker: 'KXXRP15M', priceCents: 54, edgeCents: 4.1, side: 'YES', windowLabel: '15M' },
];

export function evaluateLaunchCardGuardrails(
  priceCents: number,
  edgeCents: number
): {
  inPriceBand: boolean;
  meetsEdgeGate: boolean;
  qualifies: boolean;
  edgeTone: LaunchCardEdgeTone;
} {
  const inPriceBand =
    priceCents >= CANONICAL_LAUNCH_BAND_MIN_CENTS &&
    priceCents <= CANONICAL_LAUNCH_BAND_MAX_CENTS;
  const meetsEdgeGate = edgeCents >= CANONICAL_LAUNCH_MIN_EDGE_CENTS;
  const qualifies = inPriceBand && meetsEdgeGate;
  const edgeTone: LaunchCardEdgeTone = qualifies
    ? 'qualified'
    : !inPriceBand
      ? 'out_of_band'
      : 'subthreshold';
  return { inPriceBand, meetsEdgeGate, qualifies, edgeTone };
}

/**
 * Margin-framed pure-CSS positions for 5 unique floating Kalshi 15m crypto cards:
 * 3 stacked vertically on the left margin and 2 balanced on the right margin,
 * guaranteeing zero overlap with the centered 3D Spline robot or bottom dock.
 */
const FLOATING_CARD_MARGIN_SLOTS: readonly {
  column: 'left' | 'right';
  topPct: number;
  insetPct: number;
  animClass: 'krypt-hero-float-a' | 'krypt-hero-float-b';
  delaySec: number;
}[] = [
  { column: 'left', topPct: 18, insetPct: 3.5, animClass: 'krypt-hero-float-a', delaySec: 0 },
  { column: 'left', topPct: 44, insetPct: 5.8, animClass: 'krypt-hero-float-b', delaySec: 0.9 },
  { column: 'left', topPct: 70, insetPct: 3.8, animClass: 'krypt-hero-float-a', delaySec: 1.8 },
  { column: 'right', topPct: 26, insetPct: 4.2, animClass: 'krypt-hero-float-b', delaySec: 0.4 },
  { column: 'right', topPct: 58, insetPct: 5.4, animClass: 'krypt-hero-float-a', delaySec: 1.4 },
];

export function buildRibbonCards(
  liveTickers?: LiveTickerSeed[],
  count: number = RIBBON_CARD_COUNT
): RibbonTickerCard[] {
  const safeCount = Math.max(1, Math.min(RIBBON_CARD_COUNT, Math.floor(count)));
  const live = Array.isArray(liveTickers) ? liveTickers : [];

  // Deduplicate live tickers by base series (e.g. KXBTC15M-26DEC02 -> KXBTC15M)
  const liveBySeries = new Map<string, LiveTickerSeed>();
  for (const item of live) {
    if (!item?.ticker) continue;
    const baseSeries = item.ticker.toUpperCase().split('-')[0];
    if (baseSeries && !liveBySeries.has(baseSeries)) {
      liveBySeries.set(baseSeries, item);
    }
  }

  return DEFAULT_RIBBON_CARDS.slice(0, safeCount).map((fallback, idx) => {
    const liveItem = liveBySeries.get(fallback.ticker) ?? null;
    let side: 'YES' | 'NO' = fallback.side;
    let priceCents = fallback.priceCents;

    if (liveItem) {
      if (liveItem.side) {
        side = liveItem.side;
        priceCents =
          side === 'YES'
            ? (liveItem.yesAskCents ?? liveItem.priceCents)
            : (liveItem.noAskCents ?? liveItem.priceCents);
      } else if (
        typeof liveItem.yesAskCents === 'number' &&
        typeof liveItem.noAskCents === 'number'
      ) {
        side = liveItem.yesAskCents >= 50 ? 'YES' : 'NO';
        priceCents = side === 'YES' ? liveItem.yesAskCents : liveItem.noAskCents;
      } else {
        priceCents = liveItem.priceCents;
        side = priceCents >= 50 ? 'YES' : 'NO';
      }
    }

    const edgeCents = liveItem?.edgeCents ?? fallback.edgeCents;
    const guardrails = evaluateLaunchCardGuardrails(priceCents, edgeCents);

    return {
      id: `ribbon-${idx}`,
      ticker: liveItem?.ticker || fallback.ticker,
      priceCents,
      edgeCents,
      side,
      windowLabel: fallback.windowLabel,
      ...guardrails,
    };
  });
}

export function buildLaunchHeroFloatingCards(
  liveTickers?: LiveTickerSeed[],
  count: number = RIBBON_CARD_COUNT
): FloatingHeroCardSlot[] {
  const baseCards = buildRibbonCards(liveTickers, count);
  return baseCards.map((card, idx) => {
    const slot = FLOATING_CARD_MARGIN_SLOTS[idx % FLOATING_CARD_MARGIN_SLOTS.length];
    return {
      ...card,
      column: slot.column,
      topPct: slot.topPct,
      insetPct: slot.insetPct,
      animClass: slot.animClass,
      delaySec: slot.delaySec,
    };
  });
}

export const LAUNCH_HERO_MOTION_TIMINGS = {
  splineSettleFrames: 2,
  splineFadeMs: 750,
  splineScaleMs: 900,
  heroExitMs: 320,
  dashboardEnterMs: 320,
  viewSwitchMs: 180,
} as const;

export const LAUNCH_HERO_EASINGS = {
  reveal: 'cubic-bezier(0.16, 1, 0.3, 1)',
  exit: 'cubic-bezier(0.22, 1, 0.36, 1)',
  viewSwitch: 'ease-out',
} as const;

export interface HeroLayerStyleSpec {
  opacity: number;
  transform: string;
  transition: string;
  willChange: string;
  pointerEvents?: 'auto' | 'none';
}

export function getSplineStageRevealStyle(splineReady: boolean): HeroLayerStyleSpec {
  return {
    opacity: splineReady ? 1 : 0,
    transform: splineReady ? 'scale(1)' : 'scale(0.97)',
    transition: `opacity ${LAUNCH_HERO_MOTION_TIMINGS.splineFadeMs}ms ${LAUNCH_HERO_EASINGS.reveal}, transform ${LAUNCH_HERO_MOTION_TIMINGS.splineScaleMs}ms ${LAUNCH_HERO_EASINGS.reveal}`,
    willChange: 'transform, opacity',
  };
}

export function getLaunchHeroExitStyle(exiting: boolean): HeroLayerStyleSpec {
  return {
    opacity: exiting ? 0 : 1,
    transform: exiting ? 'scale(1.035)' : 'scale(1)',
    transition: `opacity ${LAUNCH_HERO_MOTION_TIMINGS.heroExitMs}ms ${LAUNCH_HERO_EASINGS.exit}, transform ${LAUNCH_HERO_MOTION_TIMINGS.heroExitMs}ms ${LAUNCH_HERO_EASINGS.exit}`,
    willChange: 'transform, opacity',
    pointerEvents: exiting ? 'none' : 'auto',
  };
}

/**
 * Waits N animation frames so WebGL shaders and initial cameras settle offscreen
 * before flipping visibility. Returns a cancel function for unmount cleanup.
 */
export function scheduleAfterAnimationFrames(
  frames: number,
  onReady: () => void,
  raf: (cb: FrameRequestCallback) => number = (cb) => window.requestAnimationFrame(cb),
  cancelRaf: (id: number) => void = (id) => window.cancelAnimationFrame(id)
): () => void {
  const safeFrames = Math.max(0, Math.floor(frames));
  if (safeFrames === 0) {
    onReady();
    return () => {};
  }

  let cancelled = false;
  let remaining = safeFrames;
  let handle = 0;

  const step = () => {
    if (cancelled) return;
    remaining -= 1;
    if (remaining <= 0) {
      onReady();
      return;
    }
    handle = raf(step);
  };

  handle = raf(step);

  return () => {
    cancelled = true;
    cancelRaf(handle);
  };
}

export const LAUNCH_HERO_IDLE_THRESHOLDS_MS = {
  marketInspectionMs: 15_000,
  zeroGPatrolMs: 35_000,
  curiousLeanInMs: 60_000,
} as const;

export const LAUNCH_HERO_IDLE_WAKE_TRANSITION =
  'transform 400ms cubic-bezier(0.22, 1, 0.36, 1)';

export interface IdleRobotChoreographyFrame {
  /** Normalized gaze X in [0, 1] for synthetic Spline pointermove tracking */
  normX: number;
  /** Normalized gaze Y in [0, 1] for synthetic Spline pointermove tracking */
  normY: number;
  /** GPU stage translateX in pixels */
  tx: number;
  /** GPU stage translateY in pixels */
  ty: number;
  /** GPU stage rotation in degrees */
  rotDeg: number;
  /** GPU stage uniform scale */
  scale: number;
  /** True during the Stage 3 curious lean-in visor glow peak */
  visorGlow: boolean;
  /** Semantic sub-phase for telemetry/inspection */
  phase: 'awake' | 'scan_left' | 'scan_right' | 'glance_wordmark' | 'lock_user' | 'zero_g_patrol' | 'curious_lean_in';
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Pure, deterministic choreography frame generator for the autonomous 3D Spline
 * robot idle easter egg on KryptLaunchHero:
 * - Stage 0 (awake): neutral center
 * - Stage 1 (15s — Curious Market Inspection): scans left cards -> right cards -> QUORUM -> user
 * - Stage 2 (35s — Zero-G Patrol & Head-Bob Groove): smooth figure-8 hover (±14px X, ±10px Y, ±2.5deg) + rhythmic head-bob
 * - Stage 3 (60s — Curious Lean-In Easter Egg): leans in to scale(1.07) with curious tilt & visor glow, then drifts back into patrol
 */
export function computeIdleRobotChoreographyFrame(
  idleStage: 0 | 1 | 2 | 3,
  elapsedSec: number
): IdleRobotChoreographyFrame {
  if (idleStage === 0 || !Number.isFinite(elapsedSec) || elapsedSec < 0) {
    return {
      normX: 0.5,
      normY: 0.48,
      tx: 0,
      ty: 0,
      rotDeg: 0,
      scale: 1,
      visorGlow: false,
      phase: 'awake',
    };
  }

  if (idleStage === 1) {
    // 12-second smooth market-inspection loop
    const cycle = elapsedSec % 12;
    if (cycle < 3.6) {
      // Turn head left toward KXBTC15M / KXETH15M / KXSOL15M and scan vertically
      const enter = smoothstep01(cycle / 1.5);
      const verticalScan = cycle > 1.5 ? smoothstep01((cycle - 1.5) / 2.1) : 0;
      return {
        normX: lerp(0.5, 0.14, enter),
        normY: lerp(0.48, 0.28, enter) + verticalScan * 0.34,
        tx: lerp(0, -5.5, enter),
        ty: lerp(0, -2.0, enter) + verticalScan * 3.0,
        rotDeg: lerp(0, -1.2, enter),
        scale: 1,
        visorGlow: false,
        phase: 'scan_left',
      };
    }
    if (cycle < 7.6) {
      // Sweep right across center to inspect KXDOGE15M / KXXRP15M
      const sweep = smoothstep01((cycle - 3.6) / 1.8);
      const rightScan = cycle > 5.4 ? smoothstep01((cycle - 5.4) / 2.2) : 0;
      return {
        normX: lerp(0.14, 0.86, sweep),
        normY: lerp(0.62, 0.32, sweep) + rightScan * 0.28,
        tx: lerp(-5.5, 5.5, sweep),
        ty: lerp(1.0, -1.5, sweep) + rightScan * 2.5,
        rotDeg: lerp(-1.2, 1.2, sweep),
        scale: 1,
        visorGlow: false,
        phase: 'scan_right',
      };
    }
    if (cycle < 9.8) {
      // Glance up at metallic QUORUM wordmark
      const up = smoothstep01((cycle - 7.6) / 1.4);
      return {
        normX: lerp(0.86, 0.5, up),
        normY: lerp(0.6, 0.12, up),
        tx: lerp(5.5, 0, up),
        ty: lerp(1.0, -4.5, up),
        rotDeg: lerp(1.2, 0, up),
        scale: lerp(1, 1.012, up),
        visorGlow: false,
        phase: 'glance_wordmark',
      };
    }
    // Lock eyes back onto user center
    const back = smoothstep01((cycle - 9.8) / 1.6);
    return {
      normX: 0.5,
      normY: lerp(0.12, 0.48, back),
      tx: 0,
      ty: lerp(-4.5, 0, back),
      rotDeg: 0,
      scale: lerp(1.012, 1, back),
      visorGlow: false,
      phase: 'lock_user',
    };
  }

  if (idleStage === 2) {
    // Smooth Lissajous figure-8 zero-gravity hover (±14px X, ±10px Y, ±2.5deg) + rhythmic head-bob groove
    const omega = 0.72;
    const tx = Math.sin(elapsedSec * omega) * 14;
    const ty = Math.sin(elapsedSec * omega * 2) * 10;
    const rotDeg = Math.cos(elapsedSec * omega) * 2.5;
    const scale = 1 + Math.sin(elapsedSec * 0.9) * 0.012;
    const normX = 0.5 + Math.sin(elapsedSec * omega + 0.35) * 0.3;
    const normY = 0.46 + Math.sin(elapsedSec * omega * 4) * 0.13;
    return {
      normX,
      normY,
      tx,
      ty,
      rotDeg,
      scale,
      visorGlow: false,
      phase: 'zero_g_patrol',
    };
  }

  // Stage 3 (60s — Curious Lean-In Easter Egg -> drifts back into calm patrol loop)
  const cycle = elapsedSec % 14;
  if (cycle < 6.5) {
    // Smooth raised-cosine lean-in peaking cleanly at scale(1.07)
    const u = cycle / 6.5;
    const envelope = 0.5 - 0.5 * Math.cos(u * Math.PI * 2); // 0 -> 1 at 3.25s -> 0 at 6.5s
    const headTiltSign = Math.sin(u * Math.PI * 2) >= 0 ? 1 : -1;
    return {
      normX: 0.5 + Math.sin(u * Math.PI * 2) * 0.14,
      normY: lerp(0.48, 0.42, envelope),
      tx: Math.sin(u * Math.PI * 2) * 5,
      ty: lerp(0, -6, envelope),
      rotDeg: envelope * 3.1 * (headTiltSign * 0.65 + 0.35),
      scale: lerp(1, 1.07, envelope),
      visorGlow: envelope > 0.35,
      phase: 'curious_lean_in',
    };
  }

  // Calm Zero-G patrol remainder (6.5s -> 14s)
  const patrolT = cycle - 6.5;
  const fade = smoothstep01(Math.min(patrolT / 1.2, (7.5 - patrolT) / 1.2));
  const omega = 0.68;
  return {
    normX: 0.5 + Math.sin(patrolT * omega) * 0.24 * fade,
    normY: 0.47 + Math.sin(patrolT * omega * 3) * 0.09 * fade,
    tx: Math.sin(patrolT * omega) * 11 * fade,
    ty: Math.sin(patrolT * omega * 2) * 8 * fade,
    rotDeg: Math.cos(patrolT * omega) * 2.0 * fade,
    scale: 1 + 0.01 * fade * Math.sin(patrolT * 1.1),
    visorGlow: false,
    phase: 'zero_g_patrol',
  };
}

export function formatRobotChoreographyTransform(
  frame: Pick<IdleRobotChoreographyFrame, 'tx' | 'ty' | 'rotDeg' | 'scale'>
): string {
  return `translate3d(${frame.tx.toFixed(2)}px, ${frame.ty.toFixed(2)}px, 0px) rotate(${frame.rotDeg.toFixed(2)}deg) scale(${frame.scale.toFixed(4)})`;
}


