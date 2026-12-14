import React from 'react';
import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';

export interface SceneErrorBoundaryProps {
  children: React.ReactNode;
  sceneName?: string;
  onBackToDashboard?: () => void;
  compact?: boolean;
}

interface SceneErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  resetCounter: number;
}

export class SceneErrorBoundary extends React.Component<
  SceneErrorBoundaryProps,
  SceneErrorBoundaryState
> {
  constructor(props: SceneErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      resetCounter: 0,
    };
  }

  static getDerivedStateFromError(error: unknown): Partial<SceneErrorBoundaryState> {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'WebGL / 3D rendering error encountered.';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(
      `[SceneErrorBoundary:${this.props.sceneName || '3D Scene'}] Caught runtime error:`,
      error,
      info?.componentStack
    );
  }

  handleRetry = (): void => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      resetCounter: prev.resetCounter + 1,
    }));
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      const { sceneName = '3D Scene', onBackToDashboard, compact = false } = this.props;
      return (
        <div
          role="alert"
          data-testid="scene-error-boundary-fallback"
          className={`w-full h-full flex items-center justify-center bg-[#0D0D0C] text-[#F5F5F3] ${
            compact ? 'p-4' : 'p-6'
          }`}
        >
          <div className="max-w-md w-full rounded-xl bg-[#141413] border border-[#242422] p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#EF4444] shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#F5F5F3]">
                  {sceneName} WebGL Renderer Fallback
                </h3>
                <p className="text-xs text-[#A1A09A] mt-1 leading-relaxed">
                  The interactive 3D viewport paused safely so the terminal stays responsive.
                </p>
              </div>
            </div>

            {this.state.errorMessage && (
              <div className="rounded-lg bg-[#0D0D0C] border border-[#242422] px-3 py-2 font-mono-num text-[11px] text-[#EF4444] break-words">
                {this.state.errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="scene-error-retry-btn"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#10B981] text-[#04120a] text-xs font-semibold hover:bg-[#059669] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry 3D Scene</span>
              </button>
              {onBackToDashboard && (
                <button
                  type="button"
                  data-testid="scene-error-back-dashboard-btn"
                  onClick={onBackToDashboard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1C1C1A] border border-[#242422] text-xs font-medium text-[#F5F5F3] hover:border-[#10B981] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Dashboard</span>
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <React.Fragment key={this.state.resetCounter}>
        {this.props.children}
      </React.Fragment>
    );
  }
}
