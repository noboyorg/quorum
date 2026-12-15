import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  Columns3,
  Copy,
  ExternalLink,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Monitor,
  PictureInPicture2,
  RotateCcw,
} from 'lucide-react';
import {
  ExperienceMode,
  KryptAppConfig,
  RestingOrderItem,
  SimulationState,
} from '../../simulation/engine';
import { useTelemetry } from '../../context/TelemetryContext';
import { useSaaS } from '../../context/SaaSContext';
import { FeatureGate } from '../DataViews';
import { emitGlobalToast } from '../ToastProvider';
import { TeamSyncView } from './TeamSyncView';
import { MyBookView } from './MyBookView';
import { TerminalView } from './TerminalView';
import {
  DetachedPortalWindow,
  ExternalPortalHandle,
} from '../DetachedPortalWindow';
import {
  MONITOR_LAYOUT_PRESETS,
  MONITOR_PANES,
  MonitorLayoutPreset,
  MonitorPaneId,
  MonitorPaneMeta,
  buildStandalonePaneUrl,
  cloneDocumentStylesToPopup,
  computeDetachedWindowFeatures,
  createInitialMultiMonitorState,
  multiMonitorReducer,
  resolveMultiMonitorGridSpec,
} from '../../utils/multiMonitor';

export interface MultiMonitorViewProps {
  simState: SimulationState;
  config: KryptAppConfig;
  restingOrders: RestingOrderItem[];
  experienceMode: ExperienceMode;
  onUpdateSimState: (updater: (prev: SimulationState) => SimulationState) => void;
  onUpdateConfig: (updater: (prev: KryptAppConfig) => KryptAppConfig) => void;
  onAddRestingOrder: (order: RestingOrderItem) => void;
  onCancelRestingOrder: (id: string) => void;
  onBumpRestingOrder: (id: string, deltaCents: number) => void;
  onChangeExperienceMode: (mode: ExperienceMode) => void;
  onNavigateToView: (view: string) => void;
  onOpen3DCouncilHub: () => void;
}

const BROADCAST_CHANNEL_NAME = 'krypt-multi-monitor-v1';

export const MultiMonitorView: React.FC<MultiMonitorViewProps> = ({
  simState,
  config,
  restingOrders,
  experienceMode,
  onUpdateSimState,
  onUpdateConfig,
  onAddRestingOrder,
  onCancelRestingOrder,
  onBumpRestingOrder,
  onChangeExperienceMode,
  onNavigateToView,
  onOpen3DCouncilHub,
}) => {
  const telemetry = useTelemetry();
  const { permissions } = useSaaS();
  const [workspace, dispatch] = useReducer(multiMonitorReducer, undefined, () =>
    createInitialMultiMonitorState(
      typeof window !== 'undefined'
        ? { width: window.innerWidth, height: window.innerHeight }
        : { width: 1440, height: 900 }
    )
  );

  // Track live external popup window handles keyed by paneId
  const externalHandlesRef = useRef<Map<MonitorPaneId, ExternalPortalHandle>>(
    new Map()
  );
  const [, setHandleVersion] = useState(0);
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );

  // Responsive check so CSS Grid collapses cleanly below 1024px
  useEffect(() => {
    const onResize = () => setIsNarrowViewport(window.innerWidth < 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // BroadcastChannel to coordinate multi-window focus/re-dock signals
  const channelRef = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channelRef.current = ch;
    ch.onmessage = (evt) => {
      const msg = evt.data as { type?: string; paneId?: MonitorPaneId } | null;
      if (msg?.type === 'REDOCK_REQUEST' && msg.paneId) {
        closeExternalWindow(msg.paneId);
        dispatch({ type: 'REDOCK_PANE', paneId: msg.paneId });
      }
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, []);

  const closeExternalWindow = useCallback((paneId: MonitorPaneId) => {
    const existing = externalHandlesRef.current.get(paneId);
    if (existing) {
      externalHandlesRef.current.delete(paneId);
      try {
        if (!existing.win.closed) {
          existing.win.close();
        }
      } catch {
        /* ignore cross-window close restrictions */
      }
      setHandleVersion((v) => v + 1);
    }
  }, []);

  const closeAllExternalWindows = useCallback(() => {
    (['council', 'mybook', 'terminal'] as MonitorPaneId[]).forEach((paneId) => {
      closeExternalWindow(paneId);
    });
  }, [closeExternalWindow]);

  // Ensure external portal windows close cleanly when parent unloads or view unmounts
  useEffect(() => {
    const handleParentUnload = () => {
      externalHandlesRef.current.forEach(({ win }) => {
        try {
          if (!win.closed) win.close();
        } catch {
          /* ignore */
        }
      });
      externalHandlesRef.current.clear();
    };
    window.addEventListener('beforeunload', handleParentUnload);
    return () => {
      window.removeEventListener('beforeunload', handleParentUnload);
      handleParentUnload();
    };
  }, []);

  const handleRedockPane = useCallback(
    (paneId: MonitorPaneId) => {
      closeExternalWindow(paneId);
      dispatch({ type: 'REDOCK_PANE', paneId });
      const meta = MONITOR_PANES.find((p) => p.id === paneId);
      telemetry.recordSessionEvent(
        '[SESSION]',
        'INFO',
        `Re-docked ${meta?.title ?? paneId} back into Multi-Monitor CSS Grid`
      );
    },
    [closeExternalWindow, telemetry]
  );

  const handleDetachToExternalWindow = useCallback(
    (paneId: MonitorPaneId) => {
      const meta = MONITOR_PANES.find((p) => p.id === paneId) || MONITOR_PANES[0];

      // Reuse already-open popup if still alive
      const existing = externalHandlesRef.current.get(paneId);
      if (existing && !existing.win.closed) {
        existing.win.focus();
        dispatch({
          type: 'DETACH_PANE',
          paneId,
          mode: 'window-portal',
        });
        return;
      }

      const features = computeDetachedWindowFeatures(paneId, {
        availWidth: window.screen?.availWidth ?? window.innerWidth,
        availHeight: window.screen?.availHeight ?? window.innerHeight,
        availLeft: (window.screen as Screen & { availLeft?: number })?.availLeft ?? 0,
        availTop: (window.screen as Screen & { availTop?: number })?.availTop ?? 0,
      });

      let popup: Window | null = null;
      try {
        popup = window.open('', `krypt_monitor_${paneId}`, features);
      } catch {
        popup = null;
      }

      if (!popup || popup.closed) {
        // Graceful in-viewport Floating Portal fallback when popups are blocked by browser/iframe
        dispatch({
          type: 'DETACH_PANE',
          paneId,
          mode: 'floating-portal',
          viewport: { width: window.innerWidth, height: window.innerHeight },
        });
        telemetry.recordSessionEvent(
          '[SESSION]',
          'INFO',
          `Popup restricted — detached ${meta.title} as interactive Floating Portal`
        );
        emitGlobalToast({
          kind: 'info',
          title: `${meta.title} detached as Floating Portal`,
          message:
            'Browser or preview iframe blocked popup windows, so the pane mounted via React Portal inside this viewport. Drag or resize freely, or copy its Standalone Window URL.',
          durationMs: 4200,
        });
        return;
      }

      try {
        popup.document.title = `QUORUM · ${meta.title} (Display ${meta.displayIndex})`;
        cloneDocumentStylesToPopup(document, popup.document);
        popup.document.body.innerHTML = '';
        const rootEl = popup.document.createElement('div');
        rootEl.id = `krypt-portal-root-${paneId}`;
        rootEl.style.width = '100vw';
        rootEl.style.height = '100vh';
        popup.document.body.appendChild(rootEl);

        const handleChildClose = () => {
          externalHandlesRef.current.delete(paneId);
          setHandleVersion((v) => v + 1);
          dispatch({ type: 'REDOCK_PANE', paneId });
        };
        popup.addEventListener('beforeunload', handleChildClose);

        externalHandlesRef.current.set(paneId, {
          win: popup,
          container: rootEl,
        });
        setHandleVersion((v) => v + 1);
        dispatch({
          type: 'DETACH_PANE',
          paneId,
          mode: 'window-portal',
        });
        popup.focus();

        telemetry.recordSessionEvent(
          '[SESSION]',
          'INFO',
          `Detached ${meta.title} to external browser Window Portal (Display ${meta.displayIndex})`
        );
        emitGlobalToast({
          kind: 'success',
          title: `${meta.title} detached to Monitor Window`,
          message: `Live React Portal active on Display ${meta.displayIndex}. Close the window or click Re-dock to snap it back.`,
          durationMs: 3200,
        });
      } catch {
        try {
          popup.close();
        } catch {
          /* ignore */
        }
        dispatch({
          type: 'DETACH_PANE',
          paneId,
          mode: 'floating-portal',
          viewport: { width: window.innerWidth, height: window.innerHeight },
        });
      }
    },
    [telemetry]
  );

  const handleDetachToFloatingPortal = useCallback(
    (paneId: MonitorPaneId) => {
      closeExternalWindow(paneId);
      const meta = MONITOR_PANES.find((p) => p.id === paneId) || MONITOR_PANES[0];
      dispatch({
        type: 'DETACH_PANE',
        paneId,
        mode: 'floating-portal',
        viewport: { width: window.innerWidth, height: window.innerHeight },
      });
      telemetry.recordSessionEvent(
        '[SESSION]',
        'INFO',
        `Detached ${meta.title} as draggable Floating Portal`
      );
    },
    [closeExternalWindow, telemetry]
  );

  const handleFocusDetached = useCallback((paneId: MonitorPaneId) => {
    const existing = externalHandlesRef.current.get(paneId);
    if (existing && !existing.win.closed) {
      existing.win.focus();
      return;
    }
    dispatch({ type: 'BRING_TO_FRONT', paneId });
  }, []);

  const handleCopyStandaloneUrl = useCallback((pane: MonitorPaneMeta) => {
    const url = buildStandalonePaneUrl(window.location.href, pane.id);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    emitGlobalToast({
      kind: 'success',
      title: `Copied ${pane.title} monitor URL`,
      message: `Paste in any second-monitor browser window: ${url}`,
      durationMs: 3600,
    });
  }, []);

  const handleRedockAll = useCallback(() => {
    closeAllExternalWindows();
    dispatch({ type: 'REDOCK_ALL' });
    emitGlobalToast({
      kind: 'info',
      title: 'All displays re-docked',
      message: 'Council Hub, My Book, and Terminal restored into the CSS Grid.',
      durationMs: 2600,
    });
  }, [closeAllExternalWindows]);

  const handleResetWorkspace = useCallback(() => {
    closeAllExternalWindows();
    dispatch({ type: 'RESET_WORKSPACE' });
  }, [closeAllExternalWindows]);

  const visibleMap = useMemo(
    () => ({
      council: workspace.panes.council.visible,
      mybook: workspace.panes.mybook.visible,
      terminal: workspace.panes.terminal.visible,
    }),
    [workspace.panes]
  );

  const gridSpec = useMemo(
    () =>
      resolveMultiMonitorGridSpec(
        workspace.preset,
        workspace.maximizedPaneId,
        visibleMap
      ),
    [workspace.preset, workspace.maximizedPaneId, visibleMap]
  );

  const detachedCount = useMemo(
    () =>
      MONITOR_PANES.filter((p) => workspace.panes[p.id].detachMode !== 'docked')
        .length,
    [workspace.panes]
  );

  const renderPaneModule = (paneId: MonitorPaneId) => {
    switch (paneId) {
      case 'council':
        return (
          <TeamSyncView
            simState={simState}
            config={config}
            onUpdateConfig={onUpdateConfig}
            onNavigateToHub={onOpen3DCouncilHub}
            onNavigateToAgents={() => onNavigateToView('AI Agents')}
          />
        );
      case 'mybook':
        return (
          <MyBookView
            simState={simState}
            restingOrders={restingOrders}
            onAddRestingOrder={onAddRestingOrder}
            onCancelRestingOrder={onCancelRestingOrder}
            onBumpRestingOrder={onBumpRestingOrder}
            experienceMode={experienceMode}
            onChangeExperienceMode={onChangeExperienceMode}
          />
        );
      case 'terminal':
        return (
          <TerminalView
            simState={simState}
            onUpdateSimState={onUpdateSimState}
            onAddRestingOrder={onAddRestingOrder}
            onNavigateToHub={onOpen3DCouncilHub}
          />
        );
    }
  };

  if (!permissions.canUseMultiMonitor) {
    return (
      <section
        aria-label="Multi-Monitor CSS Grid and Portal Workspace"
        data-testid="multi-monitor-view"
        className="h-full w-full overflow-y-auto p-4 md:p-6 bg-[var(--bg-canvas)] text-[var(--text-primary)]"
      >
        <FeatureGate
          allowed={false}
          requiredTier="desk"
          title="Multi-Monitor Terminal Workspace Requires Desk ($299/mo)"
          description="Upgrade to Desk ($299/mo) for multi-display CSS Grid workspaces, popped-out React Window Portals, Team Sync, and Remote Node administration."
          ctaLabel="Upgrade to Desk ($299/mo)"
          testId="multi-monitor-desk-gate"
        >
          {null}
        </FeatureGate>
      </section>
    );
  }

  return (
    <section
      aria-label="Multi-Monitor CSS Grid and Portal Workspace"
      data-testid="multi-monitor-view"
      data-layout-preset={workspace.preset}
      data-detached-count={detachedCount}
      className="h-full w-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
    >
      {/* Workspace Toolbar */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-[#10B981] shrink-0" aria-hidden="true" />
            <h1 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              Multi-Monitor Workspace
            </h1>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)] font-mono-num tabular-nums">
            <span>{gridSpec.visiblePanes.length} of 3 displays active</span>
            <span aria-hidden="true">·</span>
            <span>{detachedCount} detached via React Portal</span>
            <span aria-hidden="true">·</span>
            <span>Equity ${telemetry.equityUsd.toFixed(2)}</span>
          </div>
        </div>

        {/* CSS Grid Preset Switcher + Pane Visibility + Re-dock Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Multi-Monitor CSS Grid Presets"
            data-testid="multi-monitor-preset-group"
            className="inline-flex items-center p-0.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] gap-0.5"
          >
            {MONITOR_LAYOUT_PRESETS.map((opt) => {
              const active =
                workspace.preset === opt.id && workspace.maximizedPaneId === null;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`multi-monitor-preset-${opt.id}`}
                  aria-pressed={active}
                  title={opt.description}
                  onClick={() =>
                    dispatch({
                      type: 'SET_PRESET',
                      preset: opt.id as MonitorLayoutPreset,
                    })
                  }
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Toggle Monitor Panes"
            className="inline-flex items-center p-0.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] gap-0.5"
          >
            {MONITOR_PANES.map((pane) => {
              const rt = workspace.panes[pane.id];
              return (
                <button
                  key={pane.id}
                  type="button"
                  data-testid={`multi-monitor-toggle-${pane.id}`}
                  aria-pressed={rt.visible}
                  onClick={() =>
                    dispatch({ type: 'TOGGLE_VISIBLE', paneId: pane.id })
                  }
                  className={`px-2 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    rt.visible
                      ? 'bg-[#10B981]/15 text-[#10B981]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {pane.shortTitle}
                </button>
              );
            })}
          </div>

          {detachedCount > 0 && (
            <button
              type="button"
              data-testid="multi-monitor-redock-all-btn"
              onClick={handleRedockAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#10B981]/50 bg-[#10B981]/10 text-xs font-medium text-[#10B981] hover:bg-[#10B981]/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Re-dock All ({detachedCount})</span>
            </button>
          )}

          <button
            type="button"
            data-testid="multi-monitor-reset-btn"
            onClick={handleResetWorkspace}
            title="Reset CSS Grid layout and re-dock all windows"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Main Responsive CSS Grid Deck */}
      <div
        data-testid="multi-monitor-grid"
        style={
          isNarrowViewport
            ? {
                display: 'grid',
                gridTemplateColumns: '1fr',
                gridAutoRows: 'minmax(440px, auto)',
              }
            : {
                display: 'grid',
                gridTemplateColumns: gridSpec.gridTemplateColumns,
                gridTemplateRows: gridSpec.gridTemplateRows,
                gridTemplateAreas: gridSpec.gridTemplateAreas,
              }
        }
        className="flex-1 min-h-0 w-full gap-3 p-3 overflow-y-auto"
      >
        {MONITOR_PANES.map((pane) => {
          const rt = workspace.panes[pane.id];
          if (!rt.visible) return null;
          if (
            workspace.maximizedPaneId &&
            workspace.maximizedPaneId !== pane.id
          ) {
            return null;
          }

          const isDetached = rt.detachMode !== 'docked';
          const isMaximized = workspace.maximizedPaneId === pane.id;
          const externalHandle = externalHandlesRef.current.get(pane.id) ?? null;

          const paneContent = renderPaneModule(pane.id);

          return (
            <React.Fragment key={pane.id}>
              <article
                data-testid={`monitor-slot-${pane.id}`}
                data-detach-mode={rt.detachMode}
                style={isNarrowViewport ? undefined : { gridArea: pane.id }}
                className="min-w-0 min-h-[340px] flex flex-col rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden"
              >
                {/* Monitor Frame Header */}
                <header className="h-10 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2 shrink-0 select-none">
                  <div className="flex items-center gap-2 min-w-0">
                    <Monitor
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isDetached ? 'text-[#F59E0B]' : 'text-[#10B981]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0">
                      {pane.title}
                    </span>
                    <span className="text-[11px] font-mono-num text-[var(--text-muted)] hidden 2xl:inline truncate">
                      Display {pane.displayIndex} ·{' '}
                      {rt.detachMode === 'docked'
                        ? 'Docked'
                        : rt.detachMode === 'window-portal'
                          ? 'External Window'
                          : 'Floating Portal'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {pane.id === 'council' && (
                      <button
                        type="button"
                        data-testid="monitor-council-open-3d-btn"
                        onClick={onOpen3DCouncilHub}
                        title="Open full-screen 3D Council Chamber"
                        className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Layers className="w-3 h-3" aria-hidden="true" />
                        <span>3D</span>
                      </button>
                    )}

                    {!isDetached ? (
                      <>
                        <button
                          type="button"
                          data-testid={`monitor-float-${pane.id}`}
                          onClick={() => handleDetachToFloatingPortal(pane.id)}
                          title={`Float ${pane.title} in a draggable React Portal`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <PictureInPicture2 className="w-3 h-3" aria-hidden="true" />
                          <span>Float</span>
                        </button>
                        <button
                          type="button"
                          data-testid={`monitor-detach-${pane.id}`}
                          onClick={() => handleDetachToExternalWindow(pane.id)}
                          title={`Detach ${pane.title} to another browser window`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <ExternalLink className="w-3 h-3 text-[#10B981]" aria-hidden="true" />
                          <span>Detach</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        data-testid={`monitor-slot-redock-${pane.id}`}
                        onClick={() => handleRedockPane(pane.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#10B981]/50 bg-[#10B981]/10 text-[11px] font-medium text-[#10B981] hover:bg-[#10B981]/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <ArrowDownLeft className="w-3 h-3" aria-hidden="true" />
                        <span>Re-dock</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid={`monitor-maximize-${pane.id}`}
                      aria-label={
                        isMaximized
                          ? `Restore ${pane.title} grid size`
                          : `Maximize ${pane.title}`
                      }
                      onClick={() =>
                        dispatch({ type: 'TOGGLE_MAXIMIZE', paneId: pane.id })
                      }
                      className="inline-flex items-center justify-center p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors cursor-pointer shrink-0"
                    >
                      {isMaximized ? (
                        <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </header>

                {/* Monitor Body: Either Live Docked Component OR Detached Placeholder Slot */}
                <div className="flex-1 min-h-0 w-full overflow-y-auto bg-[var(--bg-canvas)]">
                  {!isDetached ? (
                    paneContent
                  ) : (
                    <div
                      data-testid={`monitor-detached-placeholder-${pane.id}`}
                      className="h-full w-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-[var(--bg-canvas)]"
                    >
                      <div className="w-10 h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] flex items-center justify-center">
                        <Columns3
                          className="w-5 h-5 text-[#10B981]"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="space-y-1 max-w-sm">
                        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                          {pane.title} is detached
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {rt.detachMode === 'window-portal'
                            ? `Mounted via React Portal in a separate browser window (Display ${pane.displayIndex}). Live telemetry and orders stay synced.`
                            : `Mounted via React Portal in a floating draggable frame (${rt.floatingRect.width}×${rt.floatingRect.height}).`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          data-testid={`monitor-focus-${pane.id}`}
                          onClick={() => handleFocusDetached(pane.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-medium text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
                          <span>Focus Window</span>
                        </button>
                        <button
                          type="button"
                          data-testid={`monitor-copy-url-${pane.id}`}
                          onClick={() => handleCopyStandaloneUrl(pane)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy Monitor URL</span>
                        </button>
                        <button
                          type="button"
                          data-testid={`monitor-placeholder-redock-${pane.id}`}
                          onClick={() => handleRedockPane(pane.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#10B981] text-[#04120a] text-xs font-semibold hover:bg-[#059669] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Re-dock to Grid</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>

              {/* Detached React Portal Host */}
              {isDetached && (
                <DetachedPortalWindow
                  pane={pane}
                  mode={rt.detachMode}
                  externalHandle={externalHandle}
                  floatingRect={rt.floatingRect}
                  zIndex={rt.zIndex}
                  onBringToFront={() =>
                    dispatch({ type: 'BRING_TO_FRONT', paneId: pane.id })
                  }
                  onUpdateFloatingRect={(rect) =>
                    dispatch({
                      type: 'UPDATE_FLOATING_RECT',
                      paneId: pane.id,
                      rect,
                      viewport: {
                        width: window.innerWidth,
                        height: window.innerHeight,
                      },
                    })
                  }
                  onPromoteToExternalWindow={() =>
                    handleDetachToExternalWindow(pane.id)
                  }
                  onRedock={() => handleRedockPane(pane.id)}
                >
                  {paneContent}
                </DetachedPortalWindow>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </section>
  );
};
