export type MonitorPaneId = 'council' | 'mybook' | 'terminal';

export type MonitorLayoutPreset =
  | 'command-deck'
  | 'equal-columns'
  | 'council-focus'
  | 'split-dual';

export type MonitorDetachMode = 'docked' | 'window-portal' | 'floating-portal';

export interface FloatingPortalRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MonitorPaneMeta {
  id: MonitorPaneId;
  title: string;
  shortTitle: string;
  displayIndex: number;
  subtitle: string;
  defaultWidth: number;
  defaultHeight: number;
}

export const MONITOR_PANES: readonly MonitorPaneMeta[] = [
  {
    id: 'council',
    title: 'Council Hub',
    shortTitle: 'Council',
    displayIndex: 1,
    subtitle: 'Quorum Consensus & 3D Chamber',
    defaultWidth: 960,
    defaultHeight: 720,
  },
  {
    id: 'mybook',
    title: 'My Book',
    shortTitle: 'My Book',
    displayIndex: 2,
    subtitle: 'Kalshi 15m Orderbook & Resting Queue',
    defaultWidth: 880,
    defaultHeight: 720,
  },
  {
    id: 'terminal',
    title: 'Terminal',
    shortTitle: 'Terminal',
    displayIndex: 3,
    subtitle: 'Live Execution Console & BotCtl CLI',
    defaultWidth: 840,
    defaultHeight: 620,
  },
] as const;

export const MONITOR_LAYOUT_PRESETS: ReadonlyArray<{
  id: MonitorLayoutPreset;
  label: string;
  description: string;
}> = [
  {
    id: 'command-deck',
    label: 'Command Deck',
    description: 'Council Hub & My Book over full-width Terminal',
  },
  {
    id: 'equal-columns',
    label: '3-Column Grid',
    description: 'Three side-by-side equal monitor panes',
  },
  {
    id: 'council-focus',
    label: 'Council Focus',
    description: 'Wide Council Hub left with stacked My Book & Terminal right',
  },
  {
    id: 'split-dual',
    label: 'Execution Split',
    description: 'My Book left with stacked Council Hub & Terminal right',
  },
] as const;

export interface MonitorPaneRuntimeState {
  id: MonitorPaneId;
  detachMode: MonitorDetachMode;
  visible: boolean;
  zIndex: number;
  floatingRect: FloatingPortalRect;
  lastDetachedAt: number | null;
}

export interface MultiMonitorWorkspaceState {
  preset: MonitorLayoutPreset;
  maximizedPaneId: MonitorPaneId | null;
  paneOrder: MonitorPaneId[];
  panes: Record<MonitorPaneId, MonitorPaneRuntimeState>;
  nextZIndex: number;
}

export interface MultiMonitorGridSpec {
  gridTemplateColumns: string;
  gridTemplateRows: string;
  gridTemplateAreas: string;
  visiblePanes: MonitorPaneId[];
}

export type MultiMonitorAction =
  | { type: 'SET_PRESET'; preset: MonitorLayoutPreset }
  | {
      type: 'DETACH_PANE';
      paneId: MonitorPaneId;
      mode: 'window-portal' | 'floating-portal';
      timestamp?: number;
      viewport?: { width: number; height: number };
    }
  | { type: 'REDOCK_PANE'; paneId: MonitorPaneId }
  | { type: 'REDOCK_ALL' }
  | { type: 'TOGGLE_MAXIMIZE'; paneId: MonitorPaneId }
  | { type: 'TOGGLE_VISIBLE'; paneId: MonitorPaneId }
  | { type: 'BRING_TO_FRONT'; paneId: MonitorPaneId }
  | {
      type: 'UPDATE_FLOATING_RECT';
      paneId: MonitorPaneId;
      rect: Partial<FloatingPortalRect>;
      viewport?: { width: number; height: number };
    }
  | { type: 'RESET_WORKSPACE' };

export function computeFloatingPortalRect(
  paneId: MonitorPaneId,
  viewport: { width: number; height: number } = { width: 1440, height: 900 },
  cascadeIndex = 0
): FloatingPortalRect {
  const safeVw = Math.max(360, Math.round(viewport.width));
  const safeVh = Math.max(420, Math.round(viewport.height));
  const meta = MONITOR_PANES.find((p) => p.id === paneId) || MONITOR_PANES[0];

  const width = Math.max(
    320,
    Math.min(Math.round(safeVw * 0.48), meta.defaultWidth, safeVw - 48)
  );
  const height = Math.max(
    280,
    Math.min(Math.round(safeVh * 0.56), meta.defaultHeight, safeVh - 260)
  );

  const offsetStep = 32 * (cascadeIndex % 4);
  const baseX = Math.max(24, safeVw - width - 24 - offsetStep);
  const baseY = Math.max(236, safeVh - height - 20 - offsetStep);

  return clampFloatingPortalRect({ x: baseX, y: baseY, width, height }, {
    width: safeVw,
    height: safeVh,
  });
}

export function clampFloatingPortalRect(
  rect: FloatingPortalRect,
  viewport: { width: number; height: number } = { width: 1440, height: 900 }
): FloatingPortalRect {
  const safeVw = Math.max(360, Math.round(viewport.width));
  const safeVh = Math.max(420, Math.round(viewport.height));
  const width = Math.max(320, Math.min(Math.round(rect.width), safeVw - 24));
  const height = Math.max(260, Math.min(Math.round(rect.height), safeVh - 60));
  const maxX = Math.max(12, safeVw - width - 12);
  const maxY = Math.max(48, safeVh - height - 12);
  return {
    x: Math.max(12, Math.min(Math.round(rect.x), maxX)),
    y: Math.max(48, Math.min(Math.round(rect.y), maxY)),
    width,
    height,
  };
}

export function createInitialMultiMonitorState(
  viewport: { width: number; height: number } = { width: 1440, height: 900 }
): MultiMonitorWorkspaceState {
  return {
    preset: 'command-deck',
    maximizedPaneId: null,
    paneOrder: ['council', 'mybook', 'terminal'],
    nextZIndex: 130,
    panes: {
      council: {
        id: 'council',
        detachMode: 'docked',
        visible: true,
        zIndex: 120,
        floatingRect: computeFloatingPortalRect('council', viewport, 0),
        lastDetachedAt: null,
      },
      mybook: {
        id: 'mybook',
        detachMode: 'docked',
        visible: true,
        zIndex: 121,
        floatingRect: computeFloatingPortalRect('mybook', viewport, 1),
        lastDetachedAt: null,
      },
      terminal: {
        id: 'terminal',
        detachMode: 'docked',
        visible: true,
        zIndex: 122,
        floatingRect: computeFloatingPortalRect('terminal', viewport, 2),
        lastDetachedAt: null,
      },
    },
  };
}

export function multiMonitorReducer(
  state: MultiMonitorWorkspaceState,
  action: MultiMonitorAction
): MultiMonitorWorkspaceState {
  switch (action.type) {
    case 'SET_PRESET':
      return {
        ...state,
        preset: action.preset,
        maximizedPaneId: null,
      };
    case 'DETACH_PANE': {
      const existing = state.panes[action.paneId];
      const floatingCount = Object.values(state.panes).filter(
        (p) => p.detachMode === 'floating-portal' && p.id !== action.paneId
      ).length;
      const nextRect = action.viewport
        ? computeFloatingPortalRect(action.paneId, action.viewport, floatingCount)
        : existing.floatingRect;
      return {
        ...state,
        maximizedPaneId:
          state.maximizedPaneId === action.paneId ? null : state.maximizedPaneId,
        nextZIndex: state.nextZIndex + 1,
        panes: {
          ...state.panes,
          [action.paneId]: {
            ...existing,
            visible: true,
            detachMode: action.mode,
            zIndex: state.nextZIndex,
            floatingRect: nextRect,
            lastDetachedAt: action.timestamp ?? Date.now(),
          },
        },
      };
    }
    case 'REDOCK_PANE': {
      const existing = state.panes[action.paneId];
      return {
        ...state,
        panes: {
          ...state.panes,
          [action.paneId]: {
            ...existing,
            visible: true,
            detachMode: 'docked',
          },
        },
      };
    }
    case 'REDOCK_ALL': {
      return {
        ...state,
        maximizedPaneId: null,
        panes: {
          council: { ...state.panes.council, visible: true, detachMode: 'docked' },
          mybook: { ...state.panes.mybook, visible: true, detachMode: 'docked' },
          terminal: { ...state.panes.terminal, visible: true, detachMode: 'docked' },
        },
      };
    }
    case 'TOGGLE_MAXIMIZE': {
      const nextMax = state.maximizedPaneId === action.paneId ? null : action.paneId;
      return {
        ...state,
        maximizedPaneId: nextMax,
        panes: {
          ...state.panes,
          [action.paneId]: {
            ...state.panes[action.paneId],
            visible: true,
          },
        },
      };
    }
    case 'TOGGLE_VISIBLE': {
      const currentVisible = state.paneOrder.filter((id) => state.panes[id].visible);
      const isCurrentlyVisible = state.panes[action.paneId].visible;
      // Keep at least one pane visible so the workspace never goes blank
      if (isCurrentlyVisible && currentVisible.length <= 1) {
        return state;
      }
      const nextVisible = !isCurrentlyVisible;
      return {
        ...state,
        maximizedPaneId:
          !nextVisible && state.maximizedPaneId === action.paneId
            ? null
            : state.maximizedPaneId,
        panes: {
          ...state.panes,
          [action.paneId]: {
            ...state.panes[action.paneId],
            visible: nextVisible,
            detachMode: nextVisible ? state.panes[action.paneId].detachMode : 'docked',
          },
        },
      };
    }
    case 'BRING_TO_FRONT': {
      return {
        ...state,
        nextZIndex: state.nextZIndex + 1,
        panes: {
          ...state.panes,
          [action.paneId]: {
            ...state.panes[action.paneId],
            zIndex: state.nextZIndex,
          },
        },
      };
    }
    case 'UPDATE_FLOATING_RECT': {
      const existing = state.panes[action.paneId];
      const merged: FloatingPortalRect = {
        ...existing.floatingRect,
        ...action.rect,
      };
      return {
        ...state,
        panes: {
          ...state.panes,
          [action.paneId]: {
            ...existing,
            floatingRect: clampFloatingPortalRect(merged, action.viewport),
          },
        },
      };
    }
    case 'RESET_WORKSPACE':
      return createInitialMultiMonitorState();
    default:
      return state;
  }
}

export function resolveMultiMonitorGridSpec(
  preset: MonitorLayoutPreset,
  maximizedPaneId: MonitorPaneId | null,
  visibleMap: Record<MonitorPaneId, boolean>
): MultiMonitorGridSpec {
  const ordered: MonitorPaneId[] = ['council', 'mybook', 'terminal'];
  const visiblePanes = ordered.filter((id) => visibleMap[id]);

  if (visiblePanes.length === 0) {
    return {
      gridTemplateColumns: '1fr',
      gridTemplateRows: '1fr',
      gridTemplateAreas: '"council"',
      visiblePanes: ['council'],
    };
  }

  if (maximizedPaneId && visibleMap[maximizedPaneId]) {
    return {
      gridTemplateColumns: '1fr',
      gridTemplateRows: 'minmax(560px, 1fr)',
      gridTemplateAreas: `"${maximizedPaneId}"`,
      visiblePanes: [maximizedPaneId],
    };
  }

  if (visiblePanes.length === 1) {
    const only = visiblePanes[0];
    return {
      gridTemplateColumns: '1fr',
      gridTemplateRows: 'minmax(560px, 1fr)',
      gridTemplateAreas: `"${only}"`,
      visiblePanes,
    };
  }

  if (visiblePanes.length === 2) {
    const [a, b] = visiblePanes;
    return {
      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
      gridTemplateRows: 'minmax(560px, 1fr)',
      gridTemplateAreas: `"${a} ${b}"`,
      visiblePanes,
    };
  }

  switch (preset) {
    case 'equal-columns':
      return {
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        gridTemplateRows: 'minmax(620px, 1fr)',
        gridTemplateAreas: '"council mybook terminal"',
        visiblePanes,
      };
    case 'council-focus':
      return {
        gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)',
        gridTemplateRows: 'minmax(340px, 1fr) minmax(300px, 0.9fr)',
        gridTemplateAreas: '"council mybook" "council terminal"',
        visiblePanes,
      };
    case 'split-dual':
      return {
        gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)',
        gridTemplateRows: 'minmax(340px, 1fr) minmax(300px, 0.9fr)',
        gridTemplateAreas: '"mybook council" "mybook terminal"',
        visiblePanes,
      };
    case 'command-deck':
    default:
      return {
        gridTemplateColumns: 'minmax(0, 1.12fr) minmax(0, 1fr)',
        gridTemplateRows: 'minmax(420px, 1.15fr) minmax(290px, 0.85fr)',
        gridTemplateAreas: '"council mybook" "terminal terminal"',
        visiblePanes,
      };
  }
}

export function computeDetachedWindowFeatures(
  paneId: MonitorPaneId,
  screenBounds: { availWidth: number; availHeight: number; availLeft?: number; availTop?: number } = {
    availWidth: 1920,
    availHeight: 1080,
    availLeft: 0,
    availTop: 0,
  }
): string {
  const meta = MONITOR_PANES.find((p) => p.id === paneId) || MONITOR_PANES[0];
  const availW = Math.max(800, Math.round(screenBounds.availWidth));
  const availH = Math.max(600, Math.round(screenBounds.availHeight));
  const originX = Math.round(screenBounds.availLeft ?? 0);
  const originY = Math.round(screenBounds.availTop ?? 0);

  const width = Math.min(meta.defaultWidth, Math.round(availW * 0.72));
  const height = Math.min(meta.defaultHeight, Math.round(availH * 0.82));

  const slotOffset =
    paneId === 'council' ? 40 : paneId === 'mybook' ? 120 : 200;
  const left = originX + Math.min(slotOffset, Math.max(0, availW - width));
  const top = originY + Math.min(slotOffset, Math.max(0, availH - height));

  return `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`;
}

export function parseStandalonePaneFromSearch(search: string): MonitorPaneId | null {
  try {
    const params = new URLSearchParams(search || '');
    const standalone = params.get('standalone');
    const pane = (params.get('pane') || '').toLowerCase().trim();
    if (standalone !== '1' && standalone !== 'true') {
      return null;
    }
    if (pane === 'council' || pane === 'mybook' || pane === 'terminal') {
      return pane;
    }
    return null;
  } catch {
    return null;
  }
}

export function buildStandalonePaneUrl(
  originAndPath: string,
  paneId: MonitorPaneId
): string {
  const base = originAndPath.split('?')[0];
  return `${base}?autostart=1&standalone=1&pane=${paneId}`;
}

export function cloneDocumentStylesToPopup(
  sourceDoc: Document,
  targetDoc: Document
): void {
  targetDoc.documentElement.className = sourceDoc.documentElement.className;
  const dataTheme = sourceDoc.documentElement.getAttribute('data-theme');
  if (dataTheme) {
    targetDoc.documentElement.setAttribute('data-theme', dataTheme);
  }
  const sourceStyleAttr = sourceDoc.documentElement.getAttribute('style');
  if (sourceStyleAttr) {
    targetDoc.documentElement.setAttribute('style', sourceStyleAttr);
  }

  targetDoc.head.innerHTML = '';

  const metaCharset = targetDoc.createElement('meta');
  metaCharset.setAttribute('charset', 'UTF-8');
  targetDoc.head.appendChild(metaCharset);

  const metaViewport = targetDoc.createElement('meta');
  metaViewport.setAttribute('name', 'viewport');
  metaViewport.setAttribute('content', 'width=device-width, initial-scale=1.0');
  targetDoc.head.appendChild(metaViewport);

  Array.from(sourceDoc.styleSheets).forEach((sheet) => {
    try {
      if (sheet.href) {
        const link = targetDoc.createElement('link');
        link.rel = 'stylesheet';
        link.href = sheet.href;
        targetDoc.head.appendChild(link);
      } else if (sheet.cssRules) {
        const style = targetDoc.createElement('style');
        style.textContent = Array.from(sheet.cssRules)
          .map((rule) => rule.cssText)
          .join('\n');
        targetDoc.head.appendChild(style);
      }
    } catch {
      if (sheet.href) {
        const link = targetDoc.createElement('link');
        link.rel = 'stylesheet';
        link.href = sheet.href;
        targetDoc.head.appendChild(link);
      }
    }
  });

  // Also clone inline <style> tags (e.g. Vite injected Tailwind v4 stylesheet) if not covered
  sourceDoc.querySelectorAll('link[rel="stylesheet"]').forEach((node) => {
    const href = node.getAttribute('href');
    if (href && !targetDoc.head.querySelector(`link[href="${href}"]`)) {
      targetDoc.head.appendChild(node.cloneNode(true));
    }
  });

  targetDoc.body.className = sourceDoc.body.className;
  targetDoc.body.style.margin = '0';
  targetDoc.body.style.backgroundColor = 'var(--bg-canvas, #0D0D0C)';
  targetDoc.body.style.color = 'var(--text-primary, #F5F5F3)';
  targetDoc.body.style.overflow = 'hidden';
}
