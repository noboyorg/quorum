import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { resolveOfflineBannerState } from '../utils/androidPwaSupport';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const state = resolveOfflineBannerState(isOnline);

  if (!state.visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-connectivity-banner"
      className="fixed bottom-20 md:bottom-4 left-4 right-4 sm:right-auto z-[180] max-w-md flex items-center gap-2.5 rounded-xl border border-[#F59E0B]/50 bg-[#141413]/95 px-3.5 py-2.5 text-xs text-[#F5F5F3] shadow-2xl backdrop-blur-md"
    >
      <span className="w-2 h-2 rounded-full bg-[#F59E0B] animate-pulse shrink-0" />
      <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <span className="font-semibold text-[#F59E0B] mr-1.5">{state.headline}</span>
        <span className="text-[#A1A09A]">{state.detail}</span>
      </div>
    </div>
  );
};
