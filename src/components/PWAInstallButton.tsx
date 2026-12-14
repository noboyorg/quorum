import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWAInstallButton: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  if (deferredPrompt) {
    return (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void handleInstall()}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#10B981]/40 bg-[#10B981]/10 text-xs font-medium text-[#10B981] hover:bg-[#10B981]/20 transition-colors cursor-pointer min-h-[44px] lg:min-h-[32px]"
      >
        <span className="flex items-center gap-1.5 truncate">
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Install QUORUM App</span>
        </span>
        <span className="font-mono-num text-[10px] opacity-80 shrink-0">PWA</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          data-testid="pwa-ios-install-btn"
          onClick={() => setShowIOSGuide(true)}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#242422] bg-[#141413] text-xs font-medium text-[#A1A09A] hover:text-[#F5F5F3] hover:bg-[#1C1C1A] transition-colors cursor-pointer min-h-[44px] lg:min-h-[32px]"
        >
          <span className="flex items-center gap-1.5 truncate">
            <Share className="w-3.5 h-3.5 shrink-0 text-[#10B981]" aria-hidden="true" />
            <span className="truncate">Add to Home Screen</span>
          </span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install QUORUM on iOS"
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#242422] bg-[#141413] p-5 text-[#F5F5F3] shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Install QUORUM on iOS</h3>
                <button
                  type="button"
                  aria-label="Close install guide"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-2 rounded-lg text-[#A1A09A] hover:text-[#F5F5F3] hover:bg-[#1C1C1A] min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-[#A1A09A] list-decimal list-inside">
                <li>
                  Tap the <strong className="text-[#F5F5F3]">Share</strong> icon in Safari.
                </li>
                <li>
                  Scroll down and tap <strong className="text-[#F5F5F3]">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-[#F5F5F3]">Add</strong> to launch QUORUM full-screen.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#10B981] text-[#04120a] text-xs font-bold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
