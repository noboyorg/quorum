interface CapacitorConfigShape {
  appId: string;
  appName: string;
  webDir: string;
  backgroundColor?: string;
  server?: {
    androidScheme?: 'http' | 'https';
    iosScheme?: string;
    cleartext?: boolean;
    url?: string;
  };
  android?: {
    backgroundColor?: string;
    allowMixedContent?: boolean;
    captureInput?: boolean;
    webContentsDebuggingEnabled?: boolean;
  };
  ios?: {
    backgroundColor?: string;
    contentInset?: 'automatic' | 'scrollableAxes' | 'never' | 'always';
    limitsNavigationsToAppBoundDomains?: boolean;
  };
  plugins?: {
    SplashScreen?: {
      launchShowDuration?: number;
      launchAutoHide?: boolean;
      backgroundColor?: string;
      androidSplashResourceName?: string;
      androidScaleType?: 'CENTER' | 'CENTER_CROP' | 'CENTER_INSIDE' | 'FIT_CENTER' | 'FIT_XY';
      showSpinner?: boolean;
      splashFullScreen?: boolean;
      splashImmersive?: boolean;
    };
    StatusBar?: {
      /** In Capacitor, DARK means light icons/text on a dark status bar background. */
      style?: 'DARK' | 'LIGHT' | 'DEFAULT';
      backgroundColor?: string;
      overlaysWebView?: boolean;
    };
  };
}

/**
 * Capacitor configuration for QUORUM v3.4 mobile builds (Android & iOS).
 * Intentionally avoids importing `@capacitor/cli` so `tsc --noEmit` stays green
 * before Capacitor packages are installed for native store packaging.
 * See `MOBILE_RELEASE.md` for signing and build steps.
 */
const config: CapacitorConfigShape = {
  appId: 'com.quorum.terminal',
  appName: 'QUORUM',
  webDir: 'dist',
  backgroundColor: '#050807',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#050807',
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    backgroundColor: '#050807',
    contentInset: 'automatic',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1800,
      launchAutoHide: true,
      backgroundColor: '#050807',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#050807',
      overlaysWebView: false,
    },
  },
};

export default config;
