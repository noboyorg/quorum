import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import { mapErrorToHumanMessage } from '../lib/errorMapper';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  kind: ToastKind;
  title: string;
  message: string;
  code?: string;
  createdAtMs: number;
  durationMs: number;
}

export interface EnqueueToastInput {
  kind: ToastKind;
  title?: string;
  message: string;
  code?: string;
  durationMs?: number;
}

export interface ToastContextValue {
  toasts: ToastItem[];
  pushToast: (input: EnqueueToastInput) => string;
  pushErrorToast: (err: unknown, customTitle?: string) => string;
  dismissToast: (id: string) => void;
  clearAllToasts: () => void;
}

const DEFAULT_TOAST_DURATION_MS = 3000;
const MAX_VISIBLE_TOASTS = 1;
const MAX_HISTORY_LOG_ITEMS = 50;

const toastHistoryLog: ToastItem[] = [];

export function getToastHistoryLog(): ToastItem[] {
  return [...toastHistoryLog];
}

export function clearToastHistoryLog(): void {
  toastHistoryLog.length = 0;
}

type GlobalToastListener = (input: EnqueueToastInput) => void;
const globalToastListeners = new Set<GlobalToastListener>();

export function subscribeGlobalToasts(listener: GlobalToastListener): () => void {
  globalToastListeners.add(listener);
  return () => {
    globalToastListeners.delete(listener);
  };
}

export function emitGlobalToast(input: EnqueueToastInput): void {
  for (const listener of globalToastListeners) {
    try {
      listener(input);
    } catch {
      // ignore listener errors
    }
  }
}

export function emitMappedErrorToast(err: unknown, customTitle?: string): void {
  const mapped = mapErrorToHumanMessage(err);
  emitGlobalToast({
    kind: mapped.severity === 'warning' ? 'warning' : mapped.severity === 'info' ? 'info' : 'error',
    title: customTitle || mapped.title,
    message: mapped.message,
    code: mapped.code,
    durationMs: DEFAULT_TOAST_DURATION_MS,
  });
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearAllToasts = useCallback(() => {
    for (const timer of timersRef.current.values()) {
      window.clearTimeout(timer);
    }
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const pushToast = useCallback(
    (input: EnqueueToastInput): string => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const durationMs = input.durationMs ?? DEFAULT_TOAST_DURATION_MS;
      const defaultTitle =
        input.kind === 'success'
          ? 'Confirmed'
          : input.kind === 'error'
          ? 'Notice'
          : input.kind === 'warning'
          ? 'Attention'
          : 'Update';

      const newItem: ToastItem = {
        id,
        kind: input.kind,
        title: input.title || defaultTitle,
        message: input.message,
        code: input.code,
        createdAtMs: Date.now(),
        durationMs,
      };

      toastHistoryLog.unshift(newItem);
      if (toastHistoryLog.length > MAX_HISTORY_LOG_ITEMS) {
        toastHistoryLog.length = MAX_HISTORY_LOG_ITEMS;
      }

      // Clear any previous toast timers and immediately replace the active toast (max 1 visible)
      for (const timer of timersRef.current.values()) {
        window.clearTimeout(timer);
      }
      timersRef.current.clear();

      setToasts([newItem]);

      if (durationMs > 0 && typeof window !== 'undefined') {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast]
  );

  const pushErrorToast = useCallback(
    (err: unknown, customTitle?: string): string => {
      const mapped = mapErrorToHumanMessage(err);
      return pushToast({
        kind:
          mapped.severity === 'warning'
            ? 'warning'
            : mapped.severity === 'info'
            ? 'info'
            : 'error',
        title: customTitle || mapped.title,
        message: mapped.message,
        code: mapped.code,
        durationMs: DEFAULT_TOAST_DURATION_MS,
      });
    },
    [pushToast]
  );

  useEffect(() => {
    const listener: GlobalToastListener = (input) => {
      pushToast(input);
    };
    globalToastListeners.add(listener);
    return () => {
      globalToastListeners.delete(listener);
    };
  }, [pushToast]);

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current.values()) {
        window.clearTimeout(timer);
      }
      timersRef.current.clear();
    };
  }, []);

  return (
    <ToastContext.Provider
      value={{
        toasts,
        pushToast,
        pushErrorToast,
        dismissToast,
        clearAllToasts,
      }}
    >
      {children}
      {/* Global Single-Toast Notice in Bottom-Right Corner (3s auto-dismiss, zero stacking or mid-word truncation) */}
      <div
        data-testid="global-toast-stack"
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-4 right-4 z-[200] flex flex-col gap-1.5 w-[calc(100vw-2rem)] sm:w-auto sm:max-w-md pointer-events-none"
      >
        {toasts.slice(0, MAX_VISIBLE_TOASTS).map((toast) => {
          const borderAndAccent =
            toast.kind === 'success'
              ? 'border-[#10B981]/60 text-[var(--text-primary)]'
              : toast.kind === 'error'
              ? 'border-[#EF4444]/70 text-[var(--text-primary)]'
              : toast.kind === 'warning'
              ? 'border-[#F59E0B]/70 text-[var(--text-primary)]'
              : 'border-[var(--border-subtle)] text-[var(--text-primary)]';

          const IconComponent =
            toast.kind === 'success'
              ? CheckCircle2
              : toast.kind === 'error'
              ? XCircle
              : toast.kind === 'warning'
              ? AlertTriangle
              : Info;

          const iconColor =
            toast.kind === 'success'
              ? 'text-[#10B981]'
              : toast.kind === 'error'
              ? 'text-[#EF4444]'
              : toast.kind === 'warning'
              ? 'text-[#F59E0B]'
              : 'text-[var(--text-secondary)]';

          return (
            <div
              key={toast.id}
              role={toast.kind === 'error' ? 'alert' : 'status'}
              data-testid={`toast-item-${toast.kind}`}
              data-toast-id={toast.id}
              data-toast-kind={toast.kind}
              data-toast-code={toast.code || ''}
              className={`bg-[#141413]/96 border shadow-2xl pointer-events-auto rounded-xl px-3.5 py-2.5 transition-all flex items-start justify-between gap-2.5 font-mono-num text-[11px] ${borderAndAccent}`}
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <IconComponent className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${iconColor}`} />
                <div className="min-w-0 flex-1 leading-snug break-words">
                  <span
                    data-testid="toast-item-title"
                    className="font-semibold text-[var(--text-primary)] mr-1.5"
                  >
                    {toast.title}:
                  </span>
                  <span
                    data-testid="toast-item-message"
                    className="text-[var(--text-primary)] opacity-90 whitespace-normal break-words"
                  >
                    {toast.message}
                  </span>
                </div>
              </div>
              <button
                type="button"
                data-testid="toast-item-close-btn"
                aria-label="Close notification"
                onClick={() => dismissToast(toast.id)}
                className="p-0.5 rounded bg-[#1C1C1A] border border-[#242422] text-[#A1A09A] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toasts: [],
      pushToast: (input) => {
        emitGlobalToast(input);
        return 'fallback_toast';
      },
      pushErrorToast: (err, customTitle) => {
        emitMappedErrorToast(err, customTitle);
        return 'fallback_err_toast';
      },
      dismissToast: () => {},
      clearAllToasts: () => {},
    };
  }
  return ctx;
}
