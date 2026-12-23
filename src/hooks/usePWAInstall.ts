import { useCallback, useEffect, useState } from 'react';
import {
  detectMobileInstallPlatform,
  readMobileStoreUrls,
  resolveMobileInstallUrl,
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
  isDesktop: boolean;
  isNativeAndroidShell: boolean;
  platform: MobileInstallPlatform;
  hideInstallTrigger: boolean;
  serviceWorkerReady: boolean;
  playStoreUrl: string | null;
  appStoreUrl: string | null;
  androidApkUrl: string | null;
  mobileInstallUrl: string;
  install: () => Promise<boolean>;
}

export function usePWAInstall(): UsePWAInstallState {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [serviceWorkerReady, setServiceWorkerReady] = useState(false);
  const [userAgent, setUserAgent] = useState('');
  const [maxTouchPoints, setMaxTouchPoints] = useState(0);
  const [hasNativeAndroidBridge, setHasNativeAndroidBridge] = useState(false);
  const [mobileInstallUrl, setMobileInstallUrl] = useState(() =>
    resolveMobileInstallUrl()
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const win = window as Window & {
      QuorumAndroid?: QuorumAndroidNativeBridge;
    };
    const standaloneQuery = window.matchMedia?.('(display-mode: standalone)');
    const checkStandalone = () =>
      Boolean(
        standaloneQuery?.matches ||
          (window.navigator as Navigator & { standalone?: boolean })
            .standalone === true
      );

    setIsInstalled(checkStandalone());
    setUserAgent(window.navigator.userAgent || '');
    setMaxTouchPoints(window.navigator.maxTouchPoints ?? 0);
    setHasNativeAndroidBridge(Boolean(win.QuorumAndroid));
    setMobileInstallUrl(resolveMobileInstallUrl());

    const onDisplayModeChange = () => {
      setIsInstalled(checkStandalone());
    };
    standaloneQuery?.addEventListener?.('change', onDisplayModeChange);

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
      standaloneQuery?.removeEventListener?.('change', onDisplayModeChange);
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
    maxTouchPoints,
  });

  const uaLower = userAgent.toLowerCase();
  const isIPadOS = uaLower.includes('macintosh') && maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(uaLower) || isIPadOS;
  const isAndroid = uaLower.includes('android') || hasNativeAndroidBridge;
  const isNativeAndroidShell = platform === 'android-native-shell';
  const isDesktop = !isIOS && !isAndroid && !isNativeAndroidShell;
  const { playStoreUrl, appStoreUrl, androidApkUrl } = readMobileStoreUrls();

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled:
      platform === 'installed-standalone' ||
      platform === 'android-native-shell',
    isIOS,
    isAndroid,
    isDesktop,
    isNativeAndroidShell,
    platform,
    hideInstallTrigger: shouldHideInstallTrigger(platform),
    serviceWorkerReady,
    playStoreUrl,
    appStoreUrl,
    androidApkUrl,
    mobileInstallUrl,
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
