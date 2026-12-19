import { useCallback, useEffect, useState } from 'react';
import {
  detectMobileInstallPlatform,
  shouldHideInstallTrigger,
  type MobileInstallPlatform,
  type QuorumAndroidNativeBridge,
} from '../utils/androidPwaSupport';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface UsePWAInstallState {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isNativeAndroidShell: boolean;
  platform: MobileInstallPlatform;
  hideInstallTrigger: boolean;
  serviceWorkerReady: boolean;
  install: () => Promise<boolean>;
}

export function usePWAInstall(): UsePWAInstallState {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [serviceWorkerReady, setServiceWorkerReady] = useState(false);
  const [userAgent, setUserAgent] = useState('');
  const [hasNativeAndroidBridge, setHasNativeAndroidBridge] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const win = window as Window & {
      QuorumAndroid?: QuorumAndroidNativeBridge;
    };
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;

    setIsInstalled(Boolean(isStandalone));
    setUserAgent(window.navigator.userAgent || '');
    setHasNativeAndroidBridge(Boolean(win.QuorumAndroid));

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          if (regs.length > 0) setServiceWorkerReady(true);
        })
        .catch(() => {
          // ignore SW inspection errors
        });
    }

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

  const install = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const platform = detectMobileInstallPlatform({
    userAgent,
    isStandalone: isInstalled,
    hasDeferredPrompt: Boolean(deferredPrompt),
    hasNativeAndroidBridge,
  });

  const uaLower = userAgent.toLowerCase();

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled:
      platform === 'installed-standalone' ||
      platform === 'android-native-shell',
    isIOS: /iphone|ipad|ipod/.test(uaLower),
    isAndroid: uaLower.includes('android') || hasNativeAndroidBridge,
    isNativeAndroidShell: platform === 'android-native-shell',
    platform,
    hideInstallTrigger: shouldHideInstallTrigger(platform),
    serviceWorkerReady,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
