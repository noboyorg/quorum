import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SPIKE_EVENTS_PER_PERSONA,
  formatSpikeElapsedLabel,
  projectSpikeMarkersTo1hOverlayD3,
  projectSpikeMarkersToSparklineD3,
  recordManualSpikeToggleEvent,
  summarizePersonaRecentSpikeIndicator,
} from './spikeInjectionMarkers';

test('recordManualSpikeToggleEvent records inject and clear events per persona and enforces history cap', () => {
  const baseTime = 1_764_700_000_000;
  let map = recordManualSpikeToggleEvent({}, {
    personaId: 'THE QUANT',
    action: 'injected',
    boostMs: 134,
    toggledAtTick: 10,
    nowMs: baseTime,
  });

  assert.equal(map['THE QUANT']?.length, 1);
  assert.equal(map['THE QUANT']?.[0].action, 'injected');
  assert.equal(map['THE QUANT']?.[0].boostMs, 134);
  assert.equal(map['THE QUANT']?.[0].toggledAtTick, 10);

  map = recordManualSpikeToggleEvent(map, {
    personaId: 'THE QUANT',
    action: 'cleared',
    boostMs: 0,
    toggledAtTick: 12,
    nowMs: baseTime + 5_000,
  });
  assert.equal(map['THE QUANT']?.length, 2);
  assert.equal(map['THE QUANT']?.[1].action, 'cleared');

  // Record beyond cap to ensure bounded history
  for (let i = 0; i < MAX_SPIKE_EVENTS_PER_PERSONA + 5; i += 1) {
    map = recordManualSpikeToggleEvent(map, {
      personaId: 'RISK',
      action: i % 2 === 0 ? 'injected' : 'cleared',
      boostMs: i % 2 === 0 ? 134 : 0,
      toggledAtTick: 20 + i,
      nowMs: baseTime + i * 1_000,
    });
  }
  assert.equal(map['RISK']?.length, MAX_SPIKE_EVENTS_PER_PERSONA);
});

test('projectSpikeMarkersToSparklineD3 maps timestamps onto SVG x-coordinates using d3.scaleLinear across 5m, 30m, and 1h windows', () => {
  const nowMs = 1_764_700_600_000;
  let map = recordManualSpikeToggleEvent({}, {
    personaId: 'THE QUANT',
    action: 'injected',
    boostMs: 134,
    toggledAtTick: 5,
    nowMs: nowMs - 2.5 * 60_000, // halfway through 5m window
  });
  map = recordManualSpikeToggleEvent(map, {
    personaId: 'THE QUANT',
    action: 'cleared',
    boostMs: 0,
    toggledAtTick: 10,
    nowMs: nowMs - 1_000, // right near Now
  });

  const markers5m = projectSpikeMarkersToSparklineD3({
    events: map['THE QUANT'],
    windowMinutes: 5,
    currentTick: 10,
    nowMs,
    svgWidth: 100,
    leftPad: 3,
    rightPad: 3,
  });

  assert.equal(markers5m.length, 2);
  // Halfway through 5m window should land near center (~50)
  assert.ok(markers5m[0].x >= 45 && markers5m[0].x <= 55, `Expected ~50, got ${markers5m[0].x}`);
  assert.equal(markers5m[0].colorHex, '#F59E0B');
  // Just-cleared toggle should land near right edge (~96-97)
  assert.ok(markers5m[1].x >= 92 && markers5m[1].x <= 97, `Expected near 97, got ${markers5m[1].x}`);
  assert.equal(markers5m[1].colorHex, '#22D3EE');

  // Same 2.5m-old event in 60m window should sit much closer to right edge than in 5m window
  const markers60m = projectSpikeMarkersToSparklineD3({
    events: [map['THE QUANT']![0]],
    windowMinutes: 60,
    currentTick: 10,
    nowMs,
    svgWidth: 100,
  });
  assert.ok(markers60m[0].x > markers5m[0].x);

  // Events older than the 5m window are excluded from 5m view but kept in 30m view
  const oldMap = recordManualSpikeToggleEvent({}, {
    personaId: 'DOUBT',
    action: 'injected',
    boostMs: 134,
    toggledAtTick: 1,
    nowMs: nowMs - 12 * 60_000,
  });
  assert.equal(
    projectSpikeMarkersToSparklineD3({
      events: oldMap['DOUBT'],
      windowMinutes: 5,
      currentTick: 10,
      nowMs,
    }).length,
    0
  );
  assert.equal(
    projectSpikeMarkersToSparklineD3({
      events: oldMap['DOUBT'],
      windowMinutes: 30,
      currentTick: 10,
      nowMs,
    }).length,
    1
  );
});

test('projectSpikeMarkersTo1hOverlayD3 maps events cleanly across [-59, 0] and de-conflicts rapid toggles', () => {
  const nowMs = 1_764_700_600_000;
  let map = recordManualSpikeToggleEvent({}, {
    personaId: 'PANIC',
    action: 'injected',
    boostMs: 134,
    toggledAtTick: 10,
    nowMs: nowMs - 2_000,
  });
  map = recordManualSpikeToggleEvent(map, {
    personaId: 'PANIC',
    action: 'cleared',
    boostMs: 0,
    toggledAtTick: 10,
    nowMs: nowMs - 1_000,
  });

  const markers = projectSpikeMarkersTo1hOverlayD3({
    events: map['PANIC'],
    currentTick: 10,
    innerWidth: 760,
    nowMs,
  });
  assert.equal(markers.length, 2);
  // Rapid toggles should be visually separated rather than stacked on identical x
  assert.ok(Math.abs(markers[0].x - markers[1].x) >= 18);
  assert.ok(markers[0].flagLabel.includes('+134ms'));
  assert.ok(markers[1].flagLabel.includes('CLR'));
});

test('summarizePersonaRecentSpikeIndicator returns accurate badges for idle, active injection, and recently cleared states', () => {
  const nowMs = 1_764_700_600_000;

  const idle = summarizePersonaRecentSpikeIndicator({
    events: [],
    activeBoostMs: 0,
    nowMs,
  });
  assert.equal(idle.hasEvents, false);
  assert.equal(idle.isActiveSpike, false);

  const injectedMap = recordManualSpikeToggleEvent({}, {
    personaId: 'GREED',
    action: 'injected',
    boostMs: 134,
    toggledAtTick: 8,
    nowMs: nowMs - 8_000,
  });
  const active = summarizePersonaRecentSpikeIndicator({
    events: injectedMap['GREED'],
    activeBoostMs: 134,
    nowMs,
  });
  assert.equal(active.hasEvents, true);
  assert.equal(active.isActiveSpike, true);
  assert.equal(active.accentColorHex, '#F59E0B');
  assert.ok(active.badgeLabel.includes('+134ms'));
  assert.equal(formatSpikeElapsedLabel(nowMs - 8_000, nowMs), '8s ago');

  const clearedMap = recordManualSpikeToggleEvent(injectedMap, {
    personaId: 'GREED',
    action: 'cleared',
    boostMs: 0,
    toggledAtTick: 9,
    nowMs: nowMs - 2_000,
  });
  const cleared = summarizePersonaRecentSpikeIndicator({
    events: clearedMap['GREED'],
    activeBoostMs: 0,
    nowMs,
  });
  assert.equal(cleared.hasEvents, true);
  assert.equal(cleared.isActiveSpike, false);
  assert.equal(cleared.accentColorHex, '#22D3EE');
  assert.ok(cleared.badgeLabel.includes('Cleared'));
});
