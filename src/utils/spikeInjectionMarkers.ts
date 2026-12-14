import * as d3 from 'd3';

export type ManualSpikeAction = 'injected' | 'cleared';

export interface ManualSpikeInjectionEvent {
  id: string;
  personaId: string;
  action: ManualSpikeAction;
  boostMs: number;
  toggledAtMs: number;
  toggledAtTick: number;
  timeLabel: string;
}

export type ManualSpikeEventHistoryMap = Partial<
  Record<string, ManualSpikeInjectionEvent[]>
>;

export interface ProjectedSparklineSpikeMarker {
  eventId: string;
  eventIndex: number;
  action: ManualSpikeAction;
  boostMs: number;
  toggledAtMs: number;
  toggledAtTick: number;
  timeLabel: string;
  elapsedLabel: string;
  x: number;
  normalizedPosition: number;
  colorHex: string;
  badgeText: string;
  shortTag: string;
  tooltipText: string;
}

export interface ProjectedOverlay1hSpikeMarker {
  eventId: string;
  eventIndex: number;
  action: ManualSpikeAction;
  boostMs: number;
  toggledAtMs: number;
  toggledAtTick: number;
  timeLabel: string;
  elapsedLabel: string;
  minuteOffset: number;
  x: number;
  colorHex: string;
  flagLabel: string;
  tooltipText: string;
}

export interface PersonaRecentSpikeIndicatorSummary {
  hasEvents: boolean;
  isActiveSpike: boolean;
  activeBoostMs: number;
  eventCount: number;
  injectedCount: number;
  clearedCount: number;
  latestEvent: ManualSpikeInjectionEvent | null;
  elapsedLabel: string;
  badgeLabel: string;
  compactBadgeLabel: string;
  accentColorHex: string;
  bgTintRgba: string;
  borderTintRgba: string;
  tooltipText: string;
}

export const MAX_SPIKE_EVENTS_PER_PERSONA = 12;

export function formatSpikeClockTime(timestampMs: number): string {
  const safeMs = Number.isFinite(timestampMs) ? timestampMs : Date.now();
  const dt = new Date(safeMs);
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatSpikeElapsedLabel(
  toggledAtMs: number,
  nowMs: number
): string {
  const diffSec = Math.max(0, Math.floor((nowMs - toggledAtMs) / 1000));
  if (diffSec < 5) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

/**
 * Records a manual latency spike injection or clearance toggle for a persona.
 */
export function recordManualSpikeToggleEvent(
  currentMap: ManualSpikeEventHistoryMap,
  params: {
    personaId: string;
    action: ManualSpikeAction;
    boostMs: number;
    toggledAtTick: number;
    nowMs?: number;
  }
): ManualSpikeEventHistoryMap {
  const nowMs = params.nowMs ?? Date.now();
  const existing = currentMap[params.personaId] ?? [];
  const nextSeq = existing.length + 1;
  const event: ManualSpikeInjectionEvent = {
    id: `${params.personaId}-${params.action}-${nowMs}-${nextSeq}`,
    personaId: params.personaId,
    action: params.action,
    boostMs: Math.max(0, Math.round(params.boostMs)),
    toggledAtMs: nowMs,
    toggledAtTick: params.toggledAtTick,
    timeLabel: formatSpikeClockTime(nowMs),
  };
  const nextList = [...existing, event].slice(-MAX_SPIKE_EVENTS_PER_PERSONA);
  return {
    ...currentMap,
    [params.personaId]: nextList,
  };
}

/**
 * Projects recent manual latency spike toggle events onto a sparkline's SVG X-axis
 * using d3.scaleLinear so vertical markers show exactly when spikes were toggled.
 */
export function projectSpikeMarkersToSparklineD3(params: {
  events?: ManualSpikeInjectionEvent[];
  windowMinutes: 5 | 30 | 60;
  currentTick: number;
  nowMs?: number;
  svgWidth?: number;
  leftPad?: number;
  rightPad?: number;
}): ProjectedSparklineSpikeMarker[] {
  const events = params.events ?? [];
  if (events.length === 0) return [];

  const nowMs = params.nowMs ?? Date.now();
  const svgWidth = params.svgWidth ?? 100;
  const leftPad = params.leftPad ?? 3;
  const rightPad = params.rightPad ?? 3;
  const windowMs = params.windowMinutes * 60_000;

  // D3 linear scale mapping elapsed fraction [-1 (oldest edge) .. 0 (Now)] -> [leftPad .. svgWidth - rightPad]
  const xScale = d3
    .scaleLinear()
    .domain([-1, 0])
    .range([leftPad, Math.max(leftPad + 1, svgWidth - rightPad)])
    .clamp(true);

  const visibleEvents = events.filter((ev) => {
    const elapsedMs = Math.max(0, nowMs - ev.toggledAtMs);
    return elapsedMs <= windowMs;
  });

  if (visibleEvents.length === 0) return [];

  // Prevent exact-pixel overlap when a user rapidly toggles ON then OFF within 1 second
  const occupiedX: number[] = [];

  return visibleEvents.map((ev, idx) => {
    const elapsedMs = Math.max(0, nowMs - ev.toggledAtMs);
    // Combine wall-clock elapsed time with small tick-delta shift so markers visibly advance on tick updates
    const tickDelta = Math.max(0, params.currentTick - ev.toggledAtTick);
    const effectiveElapsedMs = Math.max(elapsedMs, tickDelta * 2_500);
    const ratioFromNow = Math.min(1, effectiveElapsedMs / windowMs);
    let projectedX = Number(xScale(-ratioFromNow).toFixed(2));

    // Apply subtle leftward de-confliction (max 3.5 units per stacked event) when multiple toggles land on the same pixel
    for (const prevX of occupiedX) {
      if (Math.abs(projectedX - prevX) < 2.2) {
        projectedX = Number(Math.max(leftPad, prevX - 2.8).toFixed(2));
      }
    }
    occupiedX.push(projectedX);

    const normalizedPosition = Number(
      (projectedX / Math.max(1, svgWidth)).toFixed(3)
    );
    const isInjected = ev.action === 'injected';
    const colorHex = isInjected ? '#F59E0B' : '#22D3EE';
    const elapsedLabel = formatSpikeElapsedLabel(ev.toggledAtMs, nowMs);
    const badgeText = isInjected ? `⚡ +${ev.boostMs}ms` : '⚡ Cleared';
    const shortTag = isInjected ? `+${ev.boostMs}` : 'CLR';
    const tooltipText = isInjected
      ? `Manual latency spike INJECTED (+${ev.boostMs}ms) at ${ev.timeLabel} (${elapsedLabel}, tick #${ev.toggledAtTick})`
      : `Manual latency spike CLEARED at ${ev.timeLabel} (${elapsedLabel}, tick #${ev.toggledAtTick})`;

    return {
      eventId: ev.id,
      eventIndex: idx,
      action: ev.action,
      boostMs: ev.boostMs,
      toggledAtMs: ev.toggledAtMs,
      toggledAtTick: ev.toggledAtTick,
      timeLabel: ev.timeLabel,
      elapsedLabel,
      x: projectedX,
      normalizedPosition,
      colorHex,
      badgeText,
      shortTag,
      tooltipText,
    };
  });
}

/**
 * Projects manual spike toggle events onto the 1-hour D3 historical latency overlay
 * chart domain ([-59, 0] minutes -> [0, innerWidth]).
 */
export function projectSpikeMarkersTo1hOverlayD3(params: {
  events?: ManualSpikeInjectionEvent[];
  currentTick: number;
  innerWidth: number;
  nowMs?: number;
}): ProjectedOverlay1hSpikeMarker[] {
  const events = params.events ?? [];
  if (events.length === 0) return [];

  const nowMs = params.nowMs ?? Date.now();
  const xScale = d3
    .scaleLinear()
    .domain([-59, 0])
    .range([0, Math.max(1, params.innerWidth)])
    .clamp(true);

  const visibleEvents = events.filter((ev) => {
    const elapsedMs = Math.max(0, nowMs - ev.toggledAtMs);
    return elapsedMs <= 59 * 60_000;
  });

  const occupiedX: number[] = [];

  return visibleEvents.map((ev, idx) => {
    const elapsedMs = Math.max(0, nowMs - ev.toggledAtMs);
    const tickDelta = Math.max(0, params.currentTick - ev.toggledAtTick);
    const elapsedMins = Math.min(
      59,
      Math.max(elapsedMs / 60_000, tickDelta * 0.25)
    );
    const minuteOffset = Number((-elapsedMins).toFixed(2));
    // Keep right-edge marker slightly inset by 4px so the vertical line & flag stay crisp inside the frame
    let x = Number(Math.min(params.innerWidth - 4, xScale(minuteOffset)).toFixed(2));
    for (const prevX of occupiedX) {
      if (Math.abs(x - prevX) < 18) {
        x = Number(Math.max(14, prevX - 20).toFixed(2));
      }
    }
    occupiedX.push(x);

    const isInjected = ev.action === 'injected';
    const colorHex = isInjected ? '#F59E0B' : '#22D3EE';
    const elapsedLabel = formatSpikeElapsedLabel(ev.toggledAtMs, nowMs);
    const flagLabel = isInjected
      ? `⚡ +${ev.boostMs}ms · ${ev.timeLabel}`
      : `⚡ CLR · ${ev.timeLabel}`;
    const tooltipText = isInjected
      ? `Manual Spike Injected (+${ev.boostMs}ms) at ${ev.timeLabel} (${elapsedLabel})`
      : `Manual Spike Cleared at ${ev.timeLabel} (${elapsedLabel})`;

    return {
      eventId: ev.id,
      eventIndex: idx,
      action: ev.action,
      boostMs: ev.boostMs,
      toggledAtMs: ev.toggledAtMs,
      toggledAtTick: ev.toggledAtTick,
      timeLabel: ev.timeLabel,
      elapsedLabel,
      minuteOffset,
      x,
      colorHex,
      flagLabel,
      tooltipText,
    };
  });
}

/**
 * Summarizes the recent manual spike injection state for a persona sparkline trend card
 * so headers and debug badges stay consistent across HUD and AI Agents views.
 */
export function summarizePersonaRecentSpikeIndicator(params: {
  events?: ManualSpikeInjectionEvent[];
  activeBoostMs?: number;
  nowMs?: number;
}): PersonaRecentSpikeIndicatorSummary {
  const events = params.events ?? [];
  const activeBoostMs = Math.max(0, Math.round(params.activeBoostMs ?? 0));
  const nowMs = params.nowMs ?? Date.now();
  const latestEvent = events.length > 0 ? events[events.length - 1] : null;
  const injectedCount = events.filter((e) => e.action === 'injected').length;
  const clearedCount = events.filter((e) => e.action === 'cleared').length;
  const isActiveSpike = activeBoostMs > 0;
  const hasEvents = events.length > 0 || isActiveSpike;
  const elapsedLabel = latestEvent
    ? formatSpikeElapsedLabel(latestEvent.toggledAtMs, nowMs)
    : '';

  if (isActiveSpike) {
    const timePart = latestEvent ? ` @ ${latestEvent.timeLabel}` : '';
    return {
      hasEvents: true,
      isActiveSpike: true,
      activeBoostMs,
      eventCount: Math.max(1, events.length),
      injectedCount: Math.max(1, injectedCount),
      clearedCount,
      latestEvent,
      elapsedLabel: elapsedLabel || 'active',
      badgeLabel: `⚡ Spike +${activeBoostMs}ms${timePart}`,
      compactBadgeLabel: `⚡+${activeBoostMs}`,
      accentColorHex: '#F59E0B',
      bgTintRgba: 'rgba(245, 158, 11, 0.18)',
      borderTintRgba: 'rgba(245, 158, 11, 0.72)',
      tooltipText: latestEvent
        ? `Manual latency spike active (+${activeBoostMs}ms) · toggled at ${latestEvent.timeLabel} (${elapsedLabel}) · ${events.length} manual toggle(s) logged`
        : `Manual latency spike active (+${activeBoostMs}ms)`,
    };
  }

  if (latestEvent) {
    return {
      hasEvents: true,
      isActiveSpike: false,
      activeBoostMs: 0,
      eventCount: events.length,
      injectedCount,
      clearedCount,
      latestEvent,
      elapsedLabel,
      badgeLabel: `⚡ Cleared @ ${latestEvent.timeLabel}`,
      compactBadgeLabel: `⚡CLR`,
      accentColorHex: '#22D3EE',
      bgTintRgba: 'rgba(34, 211, 238, 0.14)',
      borderTintRgba: 'rgba(34, 211, 238, 0.62)',
      tooltipText: `Last manual spike cleared at ${latestEvent.timeLabel} (${elapsedLabel}) · ${injectedCount} injection(s), ${clearedCount} clearance(s)`,
    };
  }

  return {
    hasEvents: false,
    isActiveSpike: false,
    activeBoostMs: 0,
    eventCount: 0,
    injectedCount: 0,
    clearedCount: 0,
    latestEvent: null,
    elapsedLabel: '',
    badgeLabel: '',
    compactBadgeLabel: '',
    accentColorHex: '#94A3B8',
    bgTintRgba: 'transparent',
    borderTintRgba: 'transparent',
    tooltipText: 'No manual latency spikes injected in this session',
  };
}
