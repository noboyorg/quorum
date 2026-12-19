import type { Layout, LayoutItem, ResponsiveLayouts } from 'react-grid-layout';
import type { ExperienceMode } from '../simulation/engine';

export type DashboardBreakpoint = 'lg' | 'md' | 'sm' | 'xs';
export type DashboardLayoutPresetId = 'default' | 'trader' | 'analytics';

export type DashboardWidgetId =
  | 'hero-summary'
  | 'win-rate-gauge'
  | 'kpi-strip'
  | 'quick-start'
  | 'manual-trade'
  | 'equity-kpis'
  | 'agent-accuracy'
  | 'recent-settlements'
  | 'council-latency'
  | 'market-momentum'
  | 'risk-metrics'
  | 'equity-curve'
  | 'system-status';

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  title: string;
  category: 'Overview' | 'Trading' | 'Analytics' | 'Risk & Ops';
  beginnerHidden?: boolean;
  advancedOnly?: boolean;
  hideInAdvanced?: boolean;
}

export const DASHBOARD_WIDGET_REGISTRY: readonly DashboardWidgetMeta[] = [
  { id: 'hero-summary', title: 'Portfolio Summary', category: 'Overview' },
  { id: 'win-rate-gauge', title: 'Journal Win Rate', category: 'Overview' },
  { id: 'kpi-strip', title: 'Telemetry KPIs', category: 'Overview', beginnerHidden: true },
  {
    id: 'quick-start',
    title: 'Quick Start Presets',
    category: 'Trading',
    hideInAdvanced: true,
  },
  { id: 'manual-trade', title: 'Quick Trade Ticket', category: 'Trading' },
  { id: 'equity-kpis', title: 'Equity & Session P&L', category: 'Overview' },
  { id: 'agent-accuracy', title: 'Agent Call Accuracy', category: 'Analytics', beginnerHidden: true },
  { id: 'recent-settlements', title: 'Recent Settlements', category: 'Analytics', beginnerHidden: true },
  { id: 'council-latency', title: 'Council Latency Budget', category: 'Risk & Ops', beginnerHidden: true },
  { id: 'market-momentum', title: 'Market Momentum', category: 'Analytics', beginnerHidden: true },
  { id: 'risk-metrics', title: 'Risk Metrics & VaR', category: 'Risk & Ops', beginnerHidden: true },
  { id: 'equity-curve', title: 'Equity Curve', category: 'Analytics', beginnerHidden: true },
  { id: 'system-status', title: 'System Status', category: 'Risk & Ops', beginnerHidden: true },
] as const;

export const DASHBOARD_WIDGET_META_MAP: Record<DashboardWidgetId, DashboardWidgetMeta> =
  DASHBOARD_WIDGET_REGISTRY.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<DashboardWidgetId, DashboardWidgetMeta>
  );

export const DASHBOARD_GRID_BREAKPOINTS: Record<DashboardBreakpoint, number> = {
  lg: 1120,
  md: 860,
  sm: 600,
  xs: 0,
};

export const DASHBOARD_GRID_COLS: Record<DashboardBreakpoint, number> = {
  lg: 12,
  md: 10,
  sm: 6,
  xs: 4,
};

export const DASHBOARD_GRID_ROW_HEIGHT = 36;
export const DASHBOARD_GRID_MARGIN: readonly [number, number] = [16, 16];

export const DASHBOARD_LAYOUTS_STORAGE_KEY = 'quorum_dashboard_rgl_layouts_v1';
export const DASHBOARD_PREFS_STORAGE_KEY = 'quorum_dashboard_rgl_prefs_v1';

export interface DashboardGridPreferences {
  locked: boolean;
  preset: DashboardLayoutPresetId;
  hiddenWidgetIds: DashboardWidgetId[];
}

export const DEFAULT_DASHBOARD_GRID_PREFS: DashboardGridPreferences = {
  locked: false,
  preset: 'default',
  hiddenWidgetIds: [],
};

function makeItem(
  i: DashboardWidgetId,
  x: number,
  y: number,
  w: number,
  h: number,
  minW: number,
  minH: number
): LayoutItem {
  return { i, x, y, w, h, minW, minH };
}

function buildStackedLayout(items: readonly LayoutItem[], cols: number): LayoutItem[] {
  let cursorY = 0;
  return items.map((item) => {
    const w = Math.min(cols, Math.max(cols, item.w));
    const h = item.h;
    const minW = Math.min(cols, item.minW ?? 2);
    const minH = item.minH ?? 3;
    const next: LayoutItem = {
      i: item.i,
      x: 0,
      y: cursorY,
      w: cols,
      h,
      minW,
      minH,
    };
    cursorY += h;
    return next;
  });
}

function buildMediumLayout(lgItems: readonly LayoutItem[]): LayoutItem[] {
  const byId = new Map<string, LayoutItem>(lgItems.map((it) => [it.i, it]));
  const getH = (id: DashboardWidgetId, fallback: number) => byId.get(id)?.h ?? fallback;
  const order = [...lgItems]
    .sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x))
    .map((it) => it.i as DashboardWidgetId);

  const result: LayoutItem[] = [];
  let cursorY = 0;
  let idx = 0;
  while (idx < order.length) {
    const curr = order[idx];
    const next = order[idx + 1];
    // Pair compact split widgets side-by-side on 10-column tablet/medium screens
    if (
      (curr === 'hero-summary' && next === 'win-rate-gauge') ||
      (curr === 'equity-curve' && next === 'system-status')
    ) {
      const h = Math.max(getH(curr, 7), getH(next, 7));
      result.push(makeItem(curr, 0, cursorY, 6, h, 4, 5));
      result.push(makeItem(next, 6, cursorY, 4, h, 3, 5));
      cursorY += h;
      idx += 2;
      continue;
    }
    if (curr === 'agent-accuracy' && next === 'recent-settlements') {
      const h = Math.max(getH(curr, 11), getH(next, 11));
      result.push(makeItem(curr, 0, cursorY, 5, h, 4, 7));
      result.push(makeItem(next, 5, cursorY, 5, h, 4, 6));
      cursorY += h;
      idx += 2;
      continue;
    }
    const base = byId.get(curr)!;
    result.push(
      makeItem(
        curr,
        0,
        cursorY,
        10,
        base.h,
        Math.min(10, base.minW ?? 3),
        base.minH ?? 3
      )
    );
    cursorY += base.h;
    idx += 1;
  }
  return result;
}

export function createPresetResponsiveLayouts(
  preset: DashboardLayoutPresetId = 'default'
): ResponsiveLayouts<DashboardBreakpoint> {
  let lg: LayoutItem[];

  if (preset === 'trader') {
    lg = [
      makeItem('manual-trade', 0, 0, 8, 20, 5, 7),
      makeItem('win-rate-gauge', 8, 0, 4, 7, 3, 6),
      makeItem('system-status', 8, 7, 4, 13, 3, 7),
      makeItem('hero-summary', 0, 20, 8, 7, 4, 6),
      makeItem('kpi-strip', 0, 27, 12, 5, 4, 4),
      makeItem('quick-start', 0, 32, 12, 8, 6, 5),
      makeItem('recent-settlements', 0, 40, 6, 13, 4, 6),
      makeItem('market-momentum', 6, 40, 6, 13, 5, 6),
      makeItem('equity-kpis', 0, 53, 12, 7, 4, 5),
      makeItem('agent-accuracy', 0, 60, 6, 11, 4, 7),
      makeItem('equity-curve', 6, 60, 6, 11, 5, 7),
      makeItem('council-latency', 0, 71, 12, 9, 6, 6),
      makeItem('risk-metrics', 0, 80, 12, 11, 6, 6),
    ];
  } else if (preset === 'analytics') {
    lg = [
      makeItem('equity-curve', 0, 0, 8, 12, 5, 7),
      makeItem('win-rate-gauge', 8, 0, 4, 7, 3, 6),
      makeItem('hero-summary', 8, 7, 4, 5, 4, 5),
      makeItem('agent-accuracy', 0, 12, 6, 11, 4, 7),
      makeItem('recent-settlements', 6, 12, 6, 11, 4, 6),
      makeItem('risk-metrics', 0, 23, 12, 11, 6, 6),
      makeItem('market-momentum', 0, 34, 12, 12, 6, 6),
      makeItem('council-latency', 0, 46, 12, 9, 6, 6),
      makeItem('kpi-strip', 0, 55, 12, 5, 4, 4),
      makeItem('equity-kpis', 0, 60, 12, 7, 4, 5),
      makeItem('manual-trade', 0, 67, 8, 11, 5, 7),
      makeItem('system-status', 8, 67, 4, 11, 3, 7),
      makeItem('quick-start', 0, 78, 12, 8, 6, 5),
    ];
  } else {
    lg = [
      makeItem('hero-summary', 0, 0, 8, 7, 4, 6),
      makeItem('win-rate-gauge', 8, 0, 4, 7, 3, 6),
      makeItem('kpi-strip', 0, 7, 12, 5, 4, 4),
      makeItem('quick-start', 0, 12, 12, 8, 6, 5),
      makeItem('manual-trade', 0, 20, 12, 11, 5, 7),
      makeItem('equity-kpis', 0, 31, 12, 7, 4, 5),
      makeItem('agent-accuracy', 0, 38, 6, 11, 4, 7),
      makeItem('recent-settlements', 6, 38, 6, 11, 4, 6),
      makeItem('council-latency', 0, 49, 12, 9, 6, 6),
      makeItem('market-momentum', 0, 58, 12, 12, 6, 6),
      makeItem('risk-metrics', 0, 70, 12, 11, 6, 6),
      makeItem('equity-curve', 0, 81, 8, 11, 5, 7),
      makeItem('system-status', 8, 81, 4, 11, 3, 7),
    ];
  }

  return {
    lg,
    md: buildMediumLayout(lg),
    sm: buildStackedLayout(lg, DASHBOARD_GRID_COLS.sm),
    xs: buildStackedLayout(lg, DASHBOARD_GRID_COLS.xs),
  };
}

export const BEGINNER_ADVANCED_WIDGET_COUNT = DASHBOARD_WIDGET_REGISTRY.filter(
  (w) => w.beginnerHidden
).length;

export function getVisibleDashboardWidgetIds(
  experienceMode: ExperienceMode,
  hiddenWidgetIds: readonly DashboardWidgetId[],
  options?: {
    showBeginnerAdvancedDetails?: boolean;
  }
): DashboardWidgetId[] {
  const hiddenSet = new Set<DashboardWidgetId>(hiddenWidgetIds);
  const showBeginnerDetails = Boolean(options?.showBeginnerAdvancedDetails);
  const eligible = DASHBOARD_WIDGET_REGISTRY.filter((w) => {
    if (w.hideInAdvanced && experienceMode === 'advanced') return false;
    if (w.beginnerHidden && experienceMode === 'beginner' && !showBeginnerDetails) {
      return false;
    }
    return true;
  });
  const visible = eligible.filter((w) => !hiddenSet.has(w.id)).map((w) => w.id);
  // Guarantee at least one widget remains visible
  if (visible.length === 0 && eligible.length > 0) {
    return [eligible[0].id];
  }
  return visible;
}

export function filterResponsiveLayoutsByVisibleIds(
  layouts: ResponsiveLayouts<DashboardBreakpoint>,
  visibleIds: readonly DashboardWidgetId[]
): ResponsiveLayouts<DashboardBreakpoint> {
  const visibleSet = new Set<string>(visibleIds);
  const defaults = createPresetResponsiveLayouts('default');
  const breakpoints: DashboardBreakpoint[] = ['lg', 'md', 'sm', 'xs'];
  const filtered: ResponsiveLayouts<DashboardBreakpoint> = {};

  for (const bp of breakpoints) {
    const source = layouts[bp] ?? defaults[bp] ?? [];
    const seen = new Set<string>();
    const kept: LayoutItem[] = [];
    for (const item of source) {
      if (visibleSet.has(item.i) && !seen.has(item.i)) {
        seen.add(item.i);
        kept.push({ ...item });
      }
    }
    // Append any newly visible widget using default bounds placed at bottom
    const maxY = kept.reduce((m, it) => Math.max(m, it.y + it.h), 0);
    let appendY = maxY;
    for (const id of visibleIds) {
      if (!seen.has(id)) {
        const fallback = (defaults[bp] ?? []).find((it) => it.i === id);
        if (fallback) {
          kept.push({ ...fallback, y: appendY });
          appendY += fallback.h;
        }
      }
    }
    filtered[bp] = kept;
  }

  return filtered;
}

export function sanitizePersistedResponsiveLayouts(
  raw: unknown,
  fallbackPreset: DashboardLayoutPresetId = 'default'
): ResponsiveLayouts<DashboardBreakpoint> {
  const defaults = createPresetResponsiveLayouts(fallbackPreset);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;
  const validIds = new Set<string>(DASHBOARD_WIDGET_REGISTRY.map((w) => w.id));
  const breakpoints: DashboardBreakpoint[] = ['lg', 'md', 'sm', 'xs'];
  const result: ResponsiveLayouts<DashboardBreakpoint> = {};

  for (const bp of breakpoints) {
    const maxCols = DASHBOARD_GRID_COLS[bp];
    const defaultItems = defaults[bp] ?? [];
    const defaultMap = new Map<string, LayoutItem>(defaultItems.map((it) => [it.i, it]));
    const rawList = Array.isArray(obj[bp]) ? (obj[bp] as unknown[]) : null;

    if (!rawList || rawList.length === 0) {
      result[bp] = defaultItems.map((it) => ({ ...it }));
      continue;
    }

    const sanitized: LayoutItem[] = [];
    const seen = new Set<string>();

    for (const candidate of rawList) {
      if (!candidate || typeof candidate !== 'object') continue;
      const c = candidate as Partial<LayoutItem>;
      if (typeof c.i !== 'string' || !validIds.has(c.i) || seen.has(c.i)) continue;
      const def = defaultMap.get(c.i);
      if (!def) continue;

      const minW = Math.min(maxCols, def.minW ?? 2);
      const minH = def.minH ?? 3;
      const w = Math.max(minW, Math.min(maxCols, Math.round(Number(c.w) || def.w)));
      const h = Math.max(minH, Math.min(40, Math.round(Number(c.h) || def.h)));
      const x = Math.max(0, Math.min(maxCols - w, Math.round(Number(c.x) || 0)));
      const y = Math.max(0, Math.round(Number(c.y) || 0));

      seen.add(c.i);
      sanitized.push({ i: c.i, x, y, w, h, minW, minH });
    }

    // Merge any missing widgets from defaults at the bottom so upgrades never lose widgets
    let nextY = sanitized.reduce((m, it) => Math.max(m, it.y + it.h), 0);
    for (const def of defaultItems) {
      if (!seen.has(def.i)) {
        sanitized.push({ ...def, y: nextY });
        nextY += def.h;
      }
    }

    result[bp] = sanitized;
  }

  return result;
}

export function mergeUpdatedBreakpointLayouts(
  prevLayouts: ResponsiveLayouts<DashboardBreakpoint>,
  updatedLayouts: ResponsiveLayouts<DashboardBreakpoint>
): ResponsiveLayouts<DashboardBreakpoint> {
  const breakpoints: DashboardBreakpoint[] = ['lg', 'md', 'sm', 'xs'];
  const merged: ResponsiveLayouts<DashboardBreakpoint> = {};

  for (const bp of breakpoints) {
    const prevList = prevLayouts[bp] ?? [];
    const nextList = updatedLayouts[bp];
    if (!nextList || nextList.length === 0) {
      merged[bp] = prevList.map((it) => ({ ...it }));
      continue;
    }
    const nextById = new Map<string, LayoutItem>(nextList.map((it) => [it.i, it]));
    const combined: LayoutItem[] = [];
    const seen = new Set<string>();
    for (const item of nextList) {
      seen.add(item.i);
      combined.push({ ...item });
    }
    // Preserve coordinates of currently hidden widgets so unhiding restores their spot
    for (const oldItem of prevList) {
      if (!seen.has(oldItem.i) && !nextById.has(oldItem.i)) {
        combined.push({ ...oldItem });
      }
    }
    merged[bp] = combined;
  }

  return merged;
}

export function layoutHasOverlaps(layout: Layout): boolean {
  for (let a = 0; a < layout.length; a += 1) {
    for (let b = a + 1; b < layout.length; b += 1) {
      const i1 = layout[a];
      const i2 = layout[b];
      const noOverlap =
        i1.x + i1.w <= i2.x ||
        i2.x + i2.w <= i1.x ||
        i1.y + i1.h <= i2.y ||
        i2.y + i2.h <= i1.y;
      if (!noOverlap) return true;
    }
  }
  return false;
}

export function loadPersistedDashboardLayouts(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  fallbackPreset: DashboardLayoutPresetId = 'default'
): ResponsiveLayouts<DashboardBreakpoint> {
  if (!storage) return createPresetResponsiveLayouts(fallbackPreset);
  try {
    const raw = storage.getItem(DASHBOARD_LAYOUTS_STORAGE_KEY);
    if (!raw) return createPresetResponsiveLayouts(fallbackPreset);
    return sanitizePersistedResponsiveLayouts(JSON.parse(raw), fallbackPreset);
  } catch {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(DASHBOARD_LAYOUTS_STORAGE_KEY);
      }
    } catch {
      /* ignore */
    }
    return createPresetResponsiveLayouts(fallbackPreset);
  }
}

export function savePersistedDashboardLayouts(
  layouts: ResponsiveLayouts<DashboardBreakpoint>,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage) return;
  try {
    storage.setItem(DASHBOARD_LAYOUTS_STORAGE_KEY, JSON.stringify(layouts));
  } catch {
    // ignore quota errors
  }
}

export function loadPersistedDashboardPrefs(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): DashboardGridPreferences {
  if (!storage) return { ...DEFAULT_DASHBOARD_GRID_PREFS };
  try {
    const raw = storage.getItem(DASHBOARD_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DASHBOARD_GRID_PREFS };
    const parsed = JSON.parse(raw) as Partial<DashboardGridPreferences>;
    const validIds = new Set<string>(DASHBOARD_WIDGET_REGISTRY.map((w) => w.id));
    const preset: DashboardLayoutPresetId =
      parsed.preset === 'trader' || parsed.preset === 'analytics' ? parsed.preset : 'default';
    const hiddenWidgetIds = Array.isArray(parsed.hiddenWidgetIds)
      ? parsed.hiddenWidgetIds.filter(
          (id): id is DashboardWidgetId => typeof id === 'string' && validIds.has(id)
        )
      : [];
    return {
      locked: Boolean(parsed.locked),
      preset,
      hiddenWidgetIds,
    };
  } catch {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(DASHBOARD_PREFS_STORAGE_KEY);
      }
    } catch {
      /* ignore */
    }
    return { ...DEFAULT_DASHBOARD_GRID_PREFS };
  }
}

export function savePersistedDashboardPrefs(
  prefs: DashboardGridPreferences,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage) return;
  try {
    storage.setItem(DASHBOARD_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}
