export type ExperienceMode = 'beginner' | 'medium' | 'advanced';

export type MobileInstallPlatform =
  | 'installed-standalone'
  | 'android-native-shell'
  | 'android-native-prompt'
  | 'android-browser-guide'
  | 'desktop-native-prompt'
  | 'ios-safari-guide'
  | 'desktop-android-hub';

export interface AndroidAppMetadata {
  readonly appName: string;
  readonly shortName: string;
  readonly applicationId: string;
  readonly versionName: string;
  readonly versionCode: number;
  readonly minSdk: number;
  readonly targetSdk: number;
  readonly compileSdk: number;
  readonly canonicalUrl: string;
  readonly assetLinksPath: string;
  readonly zipDownloadFilename: string;
  readonly zipStaticPath: string;
  readonly zipApiDownloadPath: string;
  readonly gradleDebugCommand: string;
  readonly gradleReleaseBundleCommand: string;
  readonly projectDirectory: string;
  readonly supportedAndroidRange: string;
}

export const QUORUM_ANDROID_APP_CONFIG: AndroidAppMetadata = {
  appName: 'QUORUM',
  shortName: 'QUORUM',
  applicationId: 'com.quorum.terminal',
  versionName: '3.4.0',
  versionCode: 30400,
  minSdk: 26,
  targetSdk: 35,
  compileSdk: 35,
  canonicalUrl: 'https://quorums.ai.studio/',
  assetLinksPath: '/.well-known/assetlinks.json',
  zipDownloadFilename: 'quorum-android-v3.4.0.zip',
  zipStaticPath: '/downloads/quorum-android-v3.4.0.zip',
  zipApiDownloadPath: '/api/android/download-project',
  gradleDebugCommand: 'cd android && ./gradlew assembleDebug',
  gradleReleaseBundleCommand: 'cd android && ./gradlew bundleRelease',
  projectDirectory: 'android/',
  supportedAndroidRange: 'API 26–35 (Android 8–15)',
};

export interface AndroidBottomNavTab {
  readonly id: string;
  readonly label: string;
  readonly view: string | '__MENU__';
  readonly testId: string;
}

export interface PlatformDetectionInput {
  readonly userAgent: string;
  readonly isStandalone: boolean;
  readonly hasDeferredPrompt: boolean;
  readonly hasNativeAndroidBridge?: boolean;
}

export function detectMobileInstallPlatform(
  input: PlatformDetectionInput
): MobileInstallPlatform {
  const ua = (input.userAgent || '').toLowerCase();
  const isNativeAndroidWebView =
    Boolean(input.hasNativeAndroidBridge) || ua.includes('quorumandroid/');

  if (isNativeAndroidWebView) {
    return 'android-native-shell';
  }

  if (input.isStandalone) {
    return 'installed-standalone';
  }

  const isAndroid = ua.includes('android');
  const isIOS = /iphone|ipad|ipod/.test(ua);

  if (isAndroid && input.hasDeferredPrompt) {
    return 'android-native-prompt';
  }
  if (isAndroid) {
    return 'android-browser-guide';
  }
  if (input.hasDeferredPrompt) {
    return 'desktop-native-prompt';
  }
  if (isIOS) {
    return 'ios-safari-guide';
  }
  return 'desktop-android-hub';
}

export function shouldHideInstallTrigger(
  platform: MobileInstallPlatform
): boolean {
  return (
    platform === 'installed-standalone' ||
    platform === 'android-native-shell'
  );
}

export function resolveAndroidInstallButtonCopy(
  platform: MobileInstallPlatform
): { label: string; badge: string } {
  switch (platform) {
    case 'android-native-prompt':
      return { label: 'Install Android App', badge: '1-TAP' };
    case 'android-browser-guide':
      return { label: 'Download Android App', badge: 'APP' };
    case 'desktop-native-prompt':
      return { label: 'Install QUORUM App', badge: 'PWA' };
    case 'ios-safari-guide':
      return { label: 'Add to Home Screen', badge: 'iOS' };
    case 'desktop-android-hub':
      return { label: 'Download Android App', badge: 'ZIP' };
    case 'android-native-shell':
    case 'installed-standalone':
      return { label: 'Installed', badge: 'OK' };
  }
}

export function resolveAndroidBottomNavTabs(
  mode: ExperienceMode
): readonly AndroidBottomNavTab[] {
  if (mode === 'beginner') {
    return [
      { id: 'home', label: 'Home', view: 'Dashboard', testId: 'android-nav-dashboard' },
      { id: 'book', label: 'Trade', view: 'My Book', testId: 'android-nav-my-book' },
      { id: 'whales', label: 'Whales', view: 'Whale Alert', testId: 'android-nav-whales' },
      { id: 'agents', label: 'AI Chat', view: 'AI Agents', testId: 'android-nav-ai' },
      { id: 'menu', label: 'More', view: '__MENU__', testId: 'android-nav-menu' },
    ];
  }

  if (mode === 'medium') {
    return [
      { id: 'home', label: 'Home', view: 'Dashboard', testId: 'android-nav-dashboard' },
      { id: 'signals', label: 'Signals', view: 'Signals', testId: 'android-nav-signals' },
      { id: 'positions', label: 'Positions', view: 'Positions', testId: 'android-nav-positions' },
      { id: 'whales', label: 'Whales', view: 'Whale Alert', testId: 'android-nav-whales' },
      { id: 'menu', label: 'More', view: '__MENU__', testId: 'android-nav-menu' },
    ];
  }

  return [
    { id: 'home', label: 'Home', view: 'Dashboard', testId: 'android-nav-dashboard' },
    { id: 'terminal', label: 'Terminal', view: 'Terminal', testId: 'android-nav-terminal' },
    { id: 'signals', label: 'Signals', view: 'Signals', testId: 'android-nav-signals' },
    { id: 'hub', label: '3D Hub', view: 'Agent Hub', testId: 'android-nav-hub' },
    { id: 'menu', label: 'More', view: '__MENU__', testId: 'android-nav-menu' },
  ];
}

export function resolveOfflineBannerState(isOnline: boolean): {
  visible: boolean;
  headline: string;
  detail: string;
} {
  if (isOnline) {
    return {
      visible: false,
      headline: 'Online',
      detail: 'Live telemetry connected.',
    };
  }
  return {
    visible: true,
    headline: 'Offline Mode',
    detail: 'Cached QUORUM shell active — live order routing paused until reconnected.',
  };
}

export interface QuorumAndroidNativeBridge {
  getAppVersion?: () => string;
  getPlatform?: () => string;
  triggerHaptic?: (style: 'light' | 'confirm' | 'alert') => void;
}

export function triggerAndroidHapticIfAvailable(
  style: 'light' | 'confirm' | 'alert' = 'light'
): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & { QuorumAndroid?: QuorumAndroidNativeBridge };
  if (win.QuorumAndroid && typeof win.QuorumAndroid.triggerHaptic === 'function') {
    try {
      win.QuorumAndroid.triggerHaptic(style);
      return true;
    } catch {
      return false;
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(style === 'alert' ? [20, 40, 20] : style === 'confirm' ? 18 : 10);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
