import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DASHBOARD_GRID_COLS,
  DASHBOARD_WIDGET_REGISTRY,
  createPresetResponsiveLayouts,
  filterResponsiveLayoutsByVisibleIds,
  getVisibleDashboardWidgetIds,
  layoutHasOverlaps,
  loadPersistedDashboardLayouts,
  loadPersistedDashboardPrefs,
  mergeUpdatedBreakpointLayouts,
  sanitizePersistedResponsiveLayouts,
  savePersistedDashboardLayouts,
  savePersistedDashboardPrefs,
  type DashboardBreakpoint,
  type DashboardLayoutPresetId,
} from './dashboardGridLayout';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test('all preset responsive layouts have zero overlaps and respect column bounds', () => {
  const presets: DashboardLayoutPresetId[] = ['default', 'trader', 'analytics'];
  const breakpoints: DashboardBreakpoint[] = ['lg', 'md', 'sm', 'xs'];

  for (const preset of presets) {
    const layouts = createPresetResponsiveLayouts(preset);
    for (const bp of breakpoints) {
      const list = layouts[bp] ?? [];
      assert.equal(list.length, DASHBOARD_WIDGET_REGISTRY.length);
      assert.equal(
        layoutHasOverlaps(list),
        false,
        `Preset "${preset}" at breakpoint "${bp}" has overlapping widgets`
      );
      const maxCols = DASHBOARD_GRID_COLS[bp];
      for (const item of list) {
        assert.ok(item.x >= 0 && item.x + item.w <= maxCols, `${preset}/${bp}/${item.i} exceeds cols`);
        assert.ok(item.w >= (item.minW ?? 1), `${preset}/${bp}/${item.i} below minW`);
        assert.ok(item.h >= (item.minH ?? 1), `${preset}/${bp}/${item.i} below minH`);
      }
    }
  }
  const traderLg = createPresetResponsiveLayouts('trader').lg ?? [];
  const manualTrade = traderLg.find((it) => it.i === 'manual-trade');
  assert.equal(manualTrade?.h, 20);
});

test('persistence round-trip preserves custom drag/resize coordinates and recovers from corrupt storage', () => {
  const storage = createMemoryStorage();
  const base = createPresetResponsiveLayouts('default');
  const customizedLg = (base.lg ?? []).map((item) =>
    item.i === 'win-rate-gauge' ? { ...item, x: 0, y: 0, w: 6, h: 8 } : item
  );
  const customized = { ...base, lg: customizedLg };

  savePersistedDashboardLayouts(customized, storage);
  const hydrated = loadPersistedDashboardLayouts(storage);
  const winRate = (hydrated.lg ?? []).find((it) => it.i === 'win-rate-gauge');
  assert.ok(winRate);
  assert.equal(winRate.w, 6);
  assert.equal(winRate.h, 8);

  // Corrupt JSON falls back cleanly to default layouts
  storage.setItem('quorum_dashboard_rgl_layouts_v1', '{invalid-json');
  const recovered = loadPersistedDashboardLayouts(storage);
  assert.equal((recovered.lg ?? []).length, DASHBOARD_WIDGET_REGISTRY.length);
  assert.equal(layoutHasOverlaps(recovered.lg ?? []), false);
});

test('sanitizePersistedResponsiveLayouts strips unknown IDs, clamps out-of-range sizes, and appends missing widgets', () => {
  const sanitized = sanitizePersistedResponsiveLayouts({
    lg: [
      { i: 'unknown-widget', x: 0, y: 0, w: 4, h: 4 },
      { i: 'hero-summary', x: 99, y: -5, w: 40, h: 1 },
    ],
  });
  const lg = sanitized.lg ?? [];
  assert.equal(lg.length, DASHBOARD_WIDGET_REGISTRY.length);
  assert.equal(lg.some((it) => it.i === 'unknown-widget'), false);

  const hero = lg.find((it) => it.i === 'hero-summary')!;
  assert.equal(hero.w, 12);
  assert.equal(hero.x, 0);
  assert.equal(hero.y, 0);
  assert.ok(hero.h >= (hero.minH ?? 5));
});

test('visibility filtering respects experienceMode, never empties the grid, and preserves hidden widget coordinates on merge', () => {
  const advVisible = getVisibleDashboardWidgetIds('advanced', []);
  assert.equal(advVisible.includes('quick-start'), false);

  const begVisible = getVisibleDashboardWidgetIds('beginner', []);
  assert.equal(begVisible.includes('quick-start'), true);
  assert.equal(begVisible.includes('hero-summary'), true);
  assert.equal(begVisible.includes('manual-trade'), true);
  assert.equal(begVisible.includes('risk-metrics'), false);
  assert.equal(begVisible.includes('system-status'), false);
  assert.equal(begVisible.includes('market-momentum'), false);
  assert.equal(begVisible.length, 5);

  const begExpanded = getVisibleDashboardWidgetIds('beginner', [], {
    showBeginnerAdvancedDetails: true,
  });
  assert.equal(begExpanded.length, DASHBOARD_WIDGET_REGISTRY.length);
  assert.equal(begExpanded.includes('risk-metrics'), true);
  assert.equal(begExpanded.includes('system-status'), true);

  // Medium mode continues showing all widgets by default
  const medVisible = getVisibleDashboardWidgetIds('medium', []);
  assert.equal(medVisible.length, DASHBOARD_WIDGET_REGISTRY.length);

  // Hiding every widget keeps at least 1 visible widget
  const allIds = DASHBOARD_WIDGET_REGISTRY.map((w) => w.id);
  const safeVisible = getVisibleDashboardWidgetIds('advanced', allIds);
  assert.equal(safeVisible.length, 1);

  const base = createPresetResponsiveLayouts('default');
  const visibleWithoutRisk = advVisible.filter((id) => id !== 'risk-metrics');
  const filtered = filterResponsiveLayoutsByVisibleIds(base, visibleWithoutRisk);
  assert.equal((filtered.lg ?? []).some((it) => it.i === 'risk-metrics'), false);

  // Merging updated visible layout keeps hidden risk-metrics coordinates intact
  const merged = mergeUpdatedBreakpointLayouts(base, filtered);
  assert.equal((merged.lg ?? []).some((it) => it.i === 'risk-metrics'), true);
});

test('preferences persistence saves locked state, preset, and hidden widgets cleanly', () => {
  const storage = createMemoryStorage();
  savePersistedDashboardPrefs(
    {
      locked: true,
      preset: 'trader',
      hiddenWidgetIds: ['council-latency', 'risk-metrics'],
    },
    storage
  );
  const loaded = loadPersistedDashboardPrefs(storage);
  assert.equal(loaded.locked, true);
  assert.equal(loaded.preset, 'trader');
  assert.deepEqual(loaded.hiddenWidgetIds, ['council-latency', 'risk-metrics']);
});
