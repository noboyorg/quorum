import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownLeft,
  ExternalLink,
  GripHorizontal,
  Monitor,
  X,
} from 'lucide-react';
import {
  FloatingPortalRect,
  MonitorDetachMode,
  MonitorPaneMeta,
} from '../utils/multiMonitor';

export interface ExternalPortalHandle {
  win: Window;
  container: HTMLDivElement;
}

interface DetachedPortalWindowProps {
  pane: MonitorPaneMeta;
  mode: MonitorDetachMode;
  externalHandle: ExternalPortalHandle | null;
  floatingRect: FloatingPortalRect;
  zIndex: number;
  onBringToFront: () => void;
  onUpdateFloatingRect: (rect: Partial<FloatingPortalRect>) => void;
  onPromoteToExternalWindow: () => void;
  onRedock: () => void;
  children: React.ReactNode;
}

export const DetachedPortalWindow: React.FC<DetachedPortalWindowProps> = ({
  pane,
  mode,
  externalHandle,
  floatingRect,
  zIndex,
  onBringToFront,
  onUpdateFloatingRect,
  onPromoteToExternalWindow,
  onRedock,
  children,
}) => {
  const dragSessionRef = useRef<{
    kind: 'move' | 'resize';
    startX: number;
    startY: number;
    origRect: FloatingPortalRect;
  } | null>(null);

  useEffect(() => {
    if (mode !== 'floating-portal') return;

    const handlePointerMove = (evt: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;
      const dx = evt.clientX - session.startX;
      const dy = evt.clientY - session.startY;
      if (session.kind === 'move') {
        onUpdateFloatingRect({
          x: session.origRect.x + dx,
          y: session.origRect.y + dy,
        });
      } else {
        onUpdateFloatingRect({
          width: session.origRect.width + dx,
          height: session.origRect.height + dy,
        });
      }
    };

    const handlePointerUp = () => {
      dragSessionRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [mode, onUpdateFloatingRect]);

  // 1. External Browser Window Portal (React createPortal into child window document)
  if (
    mode === 'window-portal' &&
    externalHandle &&
    !externalHandle.win.closed &&
    externalHandle.container
  ) {
    const externalChrome = (
      <div
        data-testid={`portal-external-window-${pane.id}`}
        className="flex flex-col w-screen h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
      >
        <header className="h-10 px-3 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] shrink-0 select-none">
          <div className="flex items-center gap-2 min-w-0">
            <Monitor className="w-3.5 h-3.5 text-[#10B981] shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
              {pane.title}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] font-mono-num hidden sm:inline truncate">
              Display {pane.displayIndex} · Detached Window Portal · Live Sync
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid={`portal-external-redock-${pane.id}`}
              onClick={onRedock}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowDownLeft className="w-3 h-3 text-[#10B981]" aria-hidden="true" />
              <span>Re-dock to Grid</span>
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 w-full overflow-hidden">{children}</div>
      </div>
    );

    return createPortal(externalChrome, externalHandle.container);
  }

  // 2. Floating In-Viewport Portal (React createPortal into document.body with drag & resize)
  if (mode === 'floating-portal' && typeof document !== 'undefined') {
    const floatingFrame = (
      <section
        role="dialog"
        aria-label={`${pane.title} Detached Portal`}
        data-testid={`portal-floating-window-${pane.id}`}
        onPointerDown={onBringToFront}
        style={{
          left: `${floatingRect.x}px`,
          top: `${floatingRect.y}px`,
          width: `${floatingRect.width}px`,
          height: `${floatingRect.height}px`,
          zIndex,
        }}
        className="fixed flex flex-col rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden"
      >
        <div
          data-testid={`portal-floating-dragbar-${pane.id}`}
          onPointerDown={(evt) => {
            if ((evt.target as HTMLElement).closest('button')) return;
            onBringToFront();
            dragSessionRef.current = {
              kind: 'move',
              startX: evt.clientX,
              startY: evt.clientY,
              origRect: { ...floatingRect },
            };
          }}
          className="h-10 px-3 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] shrink-0 cursor-move select-none"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal
              className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
              {pane.title}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] font-mono-num hidden sm:inline truncate">
              Display {pane.displayIndex} · Floating Portal · {floatingRect.width}×{floatingRect.height}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid={`portal-floating-popout-${pane.id}`}
              onClick={onPromoteToExternalWindow}
              title="Open in separate browser window"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
              <span>Window</span>
            </button>
            <button
              type="button"
              data-testid={`portal-floating-redock-${pane.id}`}
              onClick={onRedock}
              title="Re-dock back into Multi-Monitor CSS Grid"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#10B981]/50 bg-[#10B981]/10 text-[11px] font-medium text-[#10B981] hover:bg-[#10B981]/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowDownLeft className="w-3 h-3" aria-hidden="true" />
              <span>Re-dock</span>
            </button>
            <button
              type="button"
              aria-label={`Close and re-dock ${pane.title}`}
              onClick={onRedock}
              className="inline-flex items-center justify-center p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 w-full overflow-hidden">{children}</div>

        {/* Bottom-right Resize Handle */}
        <button
          type="button"
          aria-label={`Resize ${pane.title} detached portal`}
          data-testid={`portal-floating-resize-${pane.id}`}
          onPointerDown={(evt) => {
            evt.stopPropagation();
            onBringToFront();
            dragSessionRef.current = {
              kind: 'resize',
              startX: evt.clientX,
              startY: evt.clientY,
              origRect: { ...floatingRect },
            };
          }}
          className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize flex items-end justify-end p-0.5 text-[var(--text-muted)] hover:text-[#10B981] bg-transparent border-0"
        >
          <span
            aria-hidden="true"
            className="block w-2 h-2 border-r-2 border-b-2 border-current rounded-br-[1px]"
          />
        </button>
      </section>
    );

    return createPortal(floatingFrame, document.body);
  }

  return null;
};
