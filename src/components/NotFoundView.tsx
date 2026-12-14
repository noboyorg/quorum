import React from 'react';
import { Terminal, Home } from 'lucide-react';

interface NotFoundViewProps {
  onNavigateHome: () => void;
}

export const NotFoundView: React.FC<NotFoundViewProps> = ({ onNavigateHome }) => {
  return (
    <div
      data-testid="custom-404-not-found-view"
      className="flex flex-col items-center justify-center h-full w-full p-6 bg-[#0D0D0C] text-center select-none"
    >
      <div className="krypt-card max-w-[480px] w-full p-8 relative overflow-hidden">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-lg bg-[#1C1C1A] border border-[#242422] text-[#F5F5F3] mb-5">
          <Terminal className="w-7 h-7" />
        </div>

        <div className="font-mono-num text-xs font-medium text-[#A1A09A] mb-2">
          Error 404 · Route not found
        </div>

        <h1 className="text-xl font-semibold text-[#F5F5F3] mb-2">
          This route does not exist in the active ledger session.
        </h1>

        <p className="text-xs text-[#A1A09A] leading-relaxed mb-6">
          The requested view, market feed, or terminal path could not be resolved.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            data-testid="custom-404-return-dashboard-btn"
            onClick={onNavigateHome}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-[#10B981] hover:bg-[#059669] text-[#04120a] font-medium text-xs transition-colors cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            Return to Dashboard
          </button>
        </div>

        <div className="mt-6 pt-4 border-t border-[#242422] font-mono-num text-[11px] text-[#6E6D68]">
          QUORUM v1.4 · Routing gate
        </div>
      </div>
    </div>
  );
};
