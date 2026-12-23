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
  readonly maxTouchPoints?: number;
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
  const isIPadOS =
    ua.includes('macintosh') && (input.maxTouchPoints ?? 0) > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadOS;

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

export const PLAY_STORE_PACKAGE_ID = 'com.quorum.terminal';
export const SUGGESTED_PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.quorum.terminal';

export type DownloadAppPrimaryAction = 'play-store' | 'app-store' | 'open-modal';

export interface ResolveDownloadAppPrimaryActionInput {
  readonly platform: MobileInstallPlatform;
  readonly playStoreUrl?: string | null;
  readonly appStoreUrl?: string | null;
}

export function resolveDownloadAppPrimaryAction(
  input: ResolveDownloadAppPrimaryActionInput
): DownloadAppPrimaryAction {
  const isAndroid =
    input.platform === 'android-native-prompt' ||
    input.platform === 'android-browser-guide';
  const isIOS = input.platform === 'ios-safari-guide';

  if (isAndroid && sanitizeHttpsStoreUrl(input.playStoreUrl)) {
    return 'play-store';
  }
  if (isIOS && sanitizeHttpsStoreUrl(input.appStoreUrl)) {
    return 'app-store';
  }
  return 'open-modal';
}

export interface MobileStoreUrls {
  readonly playStoreUrl: string | null;
  readonly appStoreUrl: string | null;
  readonly androidApkUrl: string | null;
}

export function sanitizeHttpsStoreUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function readMobileStoreUrls(
  envOverride?: Record<string, unknown>
): MobileStoreUrls {
  const runtimeEnv =
    envOverride ??
    (typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, unknown> }).env
      : undefined);

  return {
    playStoreUrl: sanitizeHttpsStoreUrl(runtimeEnv?.VITE_PLAY_STORE_URL),
    appStoreUrl: sanitizeHttpsStoreUrl(runtimeEnv?.VITE_APP_STORE_URL),
    androidApkUrl: sanitizeHttpsStoreUrl(runtimeEnv?.VITE_ANDROID_APK_URL),
  };
}

export function resolveMobileInstallUrl(): string {
  if (typeof window !== 'undefined' && window.location) {
    const { protocol, hostname, origin } = window.location;
    const isLocalHost =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '[::1]' ||
      hostname.endsWith('.local');
    if ((protocol === 'https:' || protocol === 'http:') && !isLocalHost && origin) {
      return `${origin}/`;
    }
  }
  return QUORUM_ANDROID_APP_CONFIG.canonicalUrl;
}

/* Zero-external-network ISO/IEC 18004 QR Code encoder (Byte mode, EC Level L, Versions 1-6) */

export interface QrCodeMatrix {
  readonly version: number;
  readonly size: number;
  readonly modules: readonly (readonly boolean[])[];
}

interface QrVersionSpec {
  readonly version: number;
  readonly size: number;
  readonly totalDataCodewords: number;
  readonly ecCodewordsPerBlock: number;
  readonly blocks: number;
  readonly alignCenter: number | null;
}

const QR_SPECS_L: readonly QrVersionSpec[] = [
  { version: 1, size: 21, totalDataCodewords: 19, ecCodewordsPerBlock: 7, blocks: 1, alignCenter: null },
  { version: 2, size: 25, totalDataCodewords: 34, ecCodewordsPerBlock: 10, blocks: 1, alignCenter: 18 },
  { version: 3, size: 29, totalDataCodewords: 55, ecCodewordsPerBlock: 15, blocks: 1, alignCenter: 22 },
  { version: 4, size: 33, totalDataCodewords: 80, ecCodewordsPerBlock: 20, blocks: 1, alignCenter: 26 },
  { version: 5, size: 37, totalDataCodewords: 108, ecCodewordsPerBlock: 26, blocks: 1, alignCenter: 30 },
  { version: 6, size: 41, totalDataCodewords: 136, ecCodewordsPerBlock: 18, blocks: 2, alignCenter: 34 },
];

const QR_GF_EXP = new Uint8Array(512);
const QR_GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    QR_GF_EXP[i] = x;
    QR_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    QR_GF_EXP[i] = QR_GF_EXP[i - 255];
  }
}

function qrGfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
}

function qrRsGeneratorPoly(ecCount: number): Uint8Array {
  let poly: number[] = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = QR_GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= qrGfMul(poly[j], factor);
    }
    poly = next;
  }
  return Uint8Array.from(poly);
}

function qrRsEncode(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = qrRsGeneratorPoly(ecCount);
  const buf = new Uint8Array(data.length + ecCount);
  buf.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = buf[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) {
        buf[i + j] ^= qrGfMul(gen[j], coef);
      }
    }
  }
  return buf.slice(data.length);
}

function qrComputeFormatBits(mask: number): number {
  const ecLevelLBits = 0b01;
  const data = (ecLevelLBits << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function qrMaskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function qrPenaltyScore(modules: boolean[][]): number {
  const n = modules.length;
  let penalty = 0;

  // Rule 1: Runs of 5+ same-color modules in rows and columns
  for (let r = 0; r < n; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += runLen - 2;
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += runLen - 2;
  }
  for (let c = 0; c < n; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += runLen - 2;
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += runLen - 2;
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = modules[r][c];
      if (
        modules[r][c + 1] === v &&
        modules[r + 1][c] === v &&
        modules[r + 1][c + 1] === v
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 3: Finder-like 1:1:3:1:1 patterns preceded or followed by 4 light modules
  const isPattern = (line: boolean[], start: number): boolean => {
    const p1 = [true, false, true, true, true, false, true, false, false, false, false];
    const p2 = [false, false, false, false, true, false, true, true, true, false, true];
    let m1 = true;
    let m2 = true;
    for (let k = 0; k < 11; k++) {
      if (line[start + k] !== p1[k]) m1 = false;
      if (line[start + k] !== p2[k]) m2 = false;
      if (!m1 && !m2) return false;
    }
    return true;
  };
  for (let r = 0; r < n; r++) {
    for (let c = 0; c <= n - 11; c++) {
      if (isPattern(modules[r], c)) penalty += 40;
    }
  }
  const colLine = new Array<boolean>(n);
  for (let c = 0; c < n; c++) {
    for (let r = 0; r < n; r++) colLine[r] = modules[r][c];
    for (let r = 0; r <= n - 11; r++) {
      if (isPattern(colLine, r)) penalty += 40;
    }
  }

  // Rule 4: Dark/light balance
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) dark++;
    }
  }
  const percent = (dark * 100) / (n * n);
  const k = Math.floor(Math.abs(percent - 50) / 5);
  penalty += k * 10;

  return penalty;
}

export function encodeQrCodeMatrix(text: string): QrCodeMatrix | null {
  if (!text) return null;
  const bytes = new TextEncoder().encode(text);
  const spec = QR_SPECS_L.find((s) => bytes.length <= s.totalDataCodewords - 2);
  if (!spec) return null;

  // Build data bitstream (Byte mode 0100 + 8-bit length + bytes + terminator + pad)
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const totalDataBits = spec.totalDataCodewords * 8;
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  for (let i = 0; i < terminatorLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords = new Uint8Array(spec.totalDataCodewords);
  let cwCount = bits.length / 8;
  for (let i = 0; i < cwCount; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
    dataCodewords[i] = byte;
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (cwCount < spec.totalDataCodewords) {
    dataCodewords[cwCount++] = padBytes[padIdx++ & 1];
  }

  // Split into RS blocks & interleave (equal-sized blocks for V1-V6 Level L)
  const blockDataLen = spec.totalDataCodewords / spec.blocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataCodewords.slice(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(qrRsEncode(slice, spec.ecCodewordsPerBlock));
  }

  const finalBits: number[] = [];
  const pushByte = (val: number) => pushBitsTo(finalBits, val, 8);
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.blocks; b++) pushByte(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) pushByte(ecBlocks[b][i]);
  }

  // Initialize base matrix & reservation mask
  const n = spec.size;
  const base: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const reserved: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));

  const setModule = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    base[r][c] = dark;
    reserved[r][c] = true;
  };

  // Finder patterns + 1-module white separator
  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        if (!inOuter) {
          setModule(top + dr, left + dc, false);
          continue;
        }
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setModule(top + dr, left + dc, onBorder || inCore);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Alignment pattern (V2-V6 single non-overlapping center)
  if (spec.alignCenter !== null) {
    const center = spec.alignCenter;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const dist = Math.max(Math.abs(dr), Math.abs(dc));
        setModule(center + dr, center + dc, dist === 2 || dist === 0);
      }
    }
  }

  // Timing patterns
  for (let i = 8; i <= n - 9; i++) {
    if (!reserved[6][i]) setModule(6, i, i % 2 === 0);
    if (!reserved[i][6]) setModule(i, 6, i % 2 === 0);
  }

  // Dark module
  setModule(n - 8, 8, true);

  // Reserve format info strips
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = true;
  }
  for (let i = 0; i < 7; i++) {
    reserved[n - 1 - i][8] = true;
  }

  // Place data bits in zig-zag columns
  let bitIdx = 0;
  let goingUp = true;
  for (let rightCol = n - 1; rightCol > 0; rightCol -= 2) {
    if (rightCol === 6) rightCol--;
    for (let step = 0; step < n; step++) {
      const r = goingUp ? n - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const c = rightCol - offset;
        if (!reserved[r][c]) {
          base[r][c] = bitIdx < finalBits.length ? finalBits[bitIdx] === 1 : false;
          bitIdx++;
        }
      }
    }
    goingUp = !goingUp;
  }

  const writeFormatInfo = (grid: boolean[][], mask: number) => {
    const fmt = qrComputeFormatBits(mask);
    // Copy 1 (around top-left finder)
    for (let i = 0; i <= 5; i++) grid[8][i] = ((fmt >> (14 - i)) & 1) === 1;
    grid[8][7] = ((fmt >> 8) & 1) === 1;
    grid[8][8] = ((fmt >> 7) & 1) === 1;
    grid[7][8] = ((fmt >> 6) & 1) === 1;
    for (let i = 0; i <= 5; i++) grid[5 - i][8] = ((fmt >> (5 - i)) & 1) === 1;

    // Copy 2 (bottom-left vertical + top-right horizontal)
    for (let i = 0; i < 7; i++) {
      grid[n - 1 - i][8] = ((fmt >> (14 - i)) & 1) === 1;
    }
    for (let i = 0; i < 8; i++) {
      grid[8][n - 8 + i] = ((fmt >> (7 - i)) & 1) === 1;
    }
  };

  // Pick optimal mask (lowest ISO/IEC 18004 penalty score)
  let bestGrid: boolean[][] | null = null;
  let bestPenalty = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.map((row, r) =>
      row.map((val, c) => (!reserved[r][c] && qrMaskCondition(mask, r, c) ? !val : val))
    );
    writeFormatInfo(candidate, mask);
    const score = qrPenaltyScore(candidate);
    if (score < bestPenalty) {
      bestPenalty = score;
      bestGrid = candidate;
    }
  }

  return bestGrid
    ? { version: spec.version, size: n, modules: bestGrid }
    : null;
}

function pushBitsTo(target: number[], val: number, count: number): void {
  for (let i = count - 1; i >= 0; i--) {
    target.push((val >> i) & 1);
  }
}

export function qrMatrixToSvgPath(matrix: QrCodeMatrix, quietZone = 4): string {
  const parts: string[] = [];
  const n = matrix.size;
  for (let r = 0; r < n; r++) {
    const row = matrix.modules[r];
    let c = 0;
    while (c < n) {
      if (!row[c]) {
        c++;
        continue;
      }
      const start = c;
      while (c < n && row[c]) c++;
      parts.push(`M${start + quietZone} ${r + quietZone}h${c - start}v1h-${c - start}z`);
    }
  }
  return parts.join('');
}
