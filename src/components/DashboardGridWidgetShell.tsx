import React from 'react';
import { EyeOff, GripVertical, Lock } from 'lucide-react';
import type { DashboardWidgetId } from '../utils/dashboardGridLayout';

export interface DashboardGridWidgetShellProps {
  widgetId: DashboardWidgetId;
  title: string;
  category: string;
  editable: boolean;
  locked: boolean;
  onHide?: (widgetId: DashboardWidgetId) => void;
  children: React.ReactNode;
}

/**
 * Clean drag/resize wrapper for each React-Grid-Layout widget in DashboardView.
 * Provides a dedicated `.dashboard-rgl-drag-handle` strip so buttons, inputs,
 * sliders, and chart hover interactions inside the widget remain 100% responsive.
 */
export const DashboardGridWidgetShell: React.FC<DashboardGridWidgetShellProps> = ({
  widgetId,
  title,
  category,
  editable,
  locked,
  onHide,
  children,
}) => {
  return (
    <div
      data-testid={`dashboard-rgl-widget-${widgetId}`}
      data-widget-id={widgetId}
      data-grid-editable={editable ? 'true' : 'false'}
      className="h-full w-full flex flex-col min-h-0 min-w-0 rounded-2xl border border-[var(--border-subtle,#242422)]/70 bg-[var(--bg-canvas,#0D0D0C)]/60 overflow-hidden transition-colors hover:border-[#10B981]/35"
    >
      <div
        data-testid={`dashboard-rgl-handle-${widgetId}`}
        data-handle-icon={editable && !locked ? 'grip' : 'lock'}
        className={`dashboard-rgl-drag-handle shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border-subtle,#242422)] bg-[var(--bg-card,#141413)] select-none ${
          editable && !locked
            ? 'cursor-grab active:cursor-grabbing hover:bg-[var(--bg-elevated,#1C1C1A)]'
            : 'cursor-default'
        }`}
        title={
          editable && !locked
            ? `Drag to reorder ${title} · Drag corner handle to resize`
            : locked
              ? 'Layout locked — click Unlock in the layout bar to drag or resize'
              : 'Stacked mobile layout — drag-and-drop is disabled on narrow screens'
        }
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {editable && !locked ? (
            <GripVertical
              data-testid={`dashboard-rgl-grip-${widgetId}`}
              className="w-3.5 h-3.5 text-[#10B981] shrink-0"
              aria-hidden="true"
            />
          ) : (
            <Lock
              data-testid={`dashboard-rgl-lock-${widgetId}`}
              className="w-3 h-3 text-[var(--text-muted,#6E6D68)] shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="font-mono-num text-[11px] font-semibold text-[var(--text-primary,#F5F5F3)] truncate">
            {title}
          </span>
          <span className="hidden sm:inline font-mono-num text-[10px] text-[var(--text-muted,#6E6D68)] uppercase tracking-wider shrink-0">
            · {category}
          </span>
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          data-rgl-no-drag="true"
        >
          {editable && !locked && onHide && (
            <button
              type="button"
              data-testid={`dashboard-rgl-hide-${widgetId}`}
              aria-label={`Hide ${title} widget`}
              title={`Hide ${title}`}
              onClick={(e) => {
                e.stopPropagation();
                onHide(widgetId);
              }}
              className="p-1 rounded text-[var(--text-muted,#6E6D68)] hover:text-[#F5F5F3] hover:bg-[var(--bg-elevated,#1C1C1A)] transition-colors cursor-pointer"
            >
              <EyeOff className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden p-1.5">
        {children}
      </div>
    </div>
  );
};
