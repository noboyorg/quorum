import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  Plus,
  QrCode,
  Share,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import {
  QUORUM_ANDROID_APP_CONFIG,
  encodeQrCodeMatrix,
  qrMatrixToSvgPath,
  resolveAndroidInstallButtonCopy,
  triggerAndroidHapticIfAvailable,
} from '../utils/androidPwaSupport';

export const OPEN_ANDROID_MODAL_EVENT = 'quorum:open-android-modal';

const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]';

const QR_QUIET_ZONE = 4;

const LocalQrCode: React.FC<{ url: string }> = ({ url }) => {
  const qrData = useMemo(() => {
    const matrix = encodeQrCodeMatrix(url);
    if (!matrix) return null;
    return {
      viewSize: matrix.size + QR_QUIET_ZONE * 2,
      path: qrMatrixToSvgPath(matrix, QR_QUIET_ZONE),
    };
  }, [url]);

  if (!qrData) {
    return (
      <div
        aria-hidden="true"
        className="w-28 h-28 shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-col items-center justify-center gap-1 text-[var(--text-secondary)]"
      >
        <QrCode className="w-7 h-7 text-[var(--accent-positive)]" />
        <span className="font-mono-num text-[10px]">COPY URL</span>
      </div>
    );
  }

  return (
    <div
      data-testid="mobile-install-qr"
      style={{ backgroundColor: '#FFFFFF' }}
      className="w-28 h-28 shrink-0 rounded-xl border border-[var(--border-subtle)] p-1.5 shadow-sm flex items-center justify-center"
    >
      <svg
        role="img"
        aria-label={`QR code linking to ${url}`}
        viewBox={`0 0 ${qrData.viewSize} ${qrData.viewSize}`}
        className="w-full h-full block"
        shapeRendering="crispEdges"
      >
        <rect width={qrData.viewSize} height={qrData.viewSize} fill="#FFFFFF" />
        <path d={qrData.path} fill="#050807" />
      </svg>
    </div>
  );
};

export interface PWAInstallButtonProps {
  mode?: 'default' | 'modal-only';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  mode = 'default',
}) => {
  const {
    isInstallable,
    isIOS,
    isAndroid,
    isDesktop,
    platform,
    hideInstallTrigger,
    serviceWorkerReady,
    playStoreUrl,
    appStoreUrl,
    androidApkUrl,
    mobileInstallUrl,
    install,
  } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'instant' | 'download'>('instant');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [promptDismissed, setPromptDismissed] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenRequest = () => {
      lastFocusedRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setActiveTab('instant');
      setModalOpen(true);
    };
    window.addEventListener(OPEN_ANDROID_MODAL_EVENT, onOpenRequest);
    return () => {
      window.removeEventListener(OPEN_ANDROID_MODAL_EVENT, onOpenRequest);
    };
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      lastFocusedRef.current?.focus?.();
    };
  }, [modalOpen]);

  if (hideInstallTrigger) return null;

  const buttonCopy = resolveAndroidInstallButtonCopy(platform);
  const openModal = (tab: 'instant' | 'download') => {
    lastFocusedRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    triggerAndroidHapticIfAvailable('light');
    setActiveTab(tab);
    setModalOpen(true);
  };

  const handleDirectInstall = async () => {
    triggerAndroidHapticIfAvailable('confirm');
    const accepted = await install();
    if (accepted) {
      setPromptDismissed(false);
      setDownloadStatus('QUORUM installed directly to your device.');
      setModalOpen(false);
    } else {
      setPromptDismissed(true);
      setDownloadStatus(
        'Install prompt dismissed — you can install anytime via your browser menu below.'
      );
      if (!modalOpen) {
        openModal('instant');
      }
    }
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      triggerAndroidHapticIfAvailable('light');
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const modalTitle = isIOS
    ? 'Install QUORUM on iOS'
    : isAndroid
      ? 'Get QUORUM for Android'
      : 'Download QUORUM App';

  const modalSubtitle =
    activeTab === 'download'
      ? `${QUORUM_ANDROID_APP_CONFIG.applicationId} · v${QUORUM_ANDROID_APP_CONFIG.versionName}`
      : isIOS
        ? `v${QUORUM_ANDROID_APP_CONFIG.versionName} · Direct iOS Install (No App Store)`
        : isAndroid
          ? `v${QUORUM_ANDROID_APP_CONFIG.versionName} · Free Direct Android Install`
          : `v${QUORUM_ANDROID_APP_CONFIG.versionName} · Free Direct Install (Android & iOS)`;

  const displayHost = (() => {
    try {
      return new URL(mobileInstallUrl).host;
    } catch {
      return 'quorums.ai.studio';
    }
  })();

  const modalNode =
    modalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quorum-android-modal-title"
            data-testid="android-app-modal"
            className="fixed inset-0 z-[220] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-[2px] p-0 sm:p-4"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="w-full max-w-lg max-h-[90dvh] sm:max-h-[min(90dvh,760px)] overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xl"
              style={{
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-card)]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 flex items-center justify-center shrink-0">
                    {isDesktop ? (
                      <Download
                        className="w-4 h-4 text-[var(--accent-positive)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Smartphone
                        className="w-4 h-4 text-[var(--accent-positive)]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="quorum-android-modal-title"
                      className="text-sm font-semibold tracking-tight truncate text-[var(--text-primary)]"
                    >
                      {modalTitle}
                    </h3>
                    <p className="font-mono-num text-[11px] text-[var(--text-secondary)] truncate">
                      {modalSubtitle}
                    </p>
                  </div>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  data-testid="android-modal-close-btn"
                  aria-label="Close download app dialog"
                  onClick={() => setModalOpen(false)}
                  className={`p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer transition-colors ${FOCUS_RING_CLASS}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs (hidden on iOS when showing sleek 2-step sheet unless user is on Android/Desktop) */}
              {!isIOS && (
                <div className="px-5 pt-4">
                  <div
                    role="tablist"
                    aria-label="Download options"
                    className="grid grid-cols-2 gap-1 p-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  >
                    <button
                      type="button"
                      role="tab"
                      data-testid="android-tab-instant"
                      aria-selected={activeTab === 'instant'}
                      onClick={() => setActiveTab('instant')}
                      className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${FOCUS_RING_CLASS} ${
                        activeTab === 'instant'
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[#10B981]/45'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                      }`}
                    >
                      {isAndroid ? 'Free Install' : 'Android & iOS (Free)'}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      data-testid="android-tab-download"
                      aria-selected={activeTab === 'download'}
                      onClick={() => setActiveTab('download')}
                      className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${FOCUS_RING_CLASS} ${
                        activeTab === 'download'
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[#10B981]/45'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                      }`}
                    >
                      Android ZIP (APK / AAB)
                    </button>
                  </div>
                </div>
              )}

              {/* Body */}
              <div className="p-5 space-y-4">
                {activeTab === 'instant' || isIOS ? (
                  <>
                    {/* Primary CTA: Store Link or Google Play Rollout Status */}
                    {isAndroid && playStoreUrl && (
                      <a
                        href={playStoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="play-store-link"
                        onClick={() => triggerAndroidHapticIfAvailable('confirm')}
                        className={`w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#10B981] text-[#04120a] text-xs font-bold hover:bg-[#34D399] transition-colors cursor-pointer no-underline px-4 ${FOCUS_RING_CLASS}`}
                      >
                        <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Open on Google Play</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    )}

                    {isAndroid && !playStoreUrl && (
                      <div
                        data-testid="play-store-coming-soon-card"
                        className="rounded-xl border border-[#10B981]/50 bg-[#10B981]/5 p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                              <Smartphone
                                className="w-4 h-4 text-[var(--accent-positive)] shrink-0"
                                aria-hidden="true"
                              />
                              <span>Free Direct Android App</span>
                            </div>
                            <div className="font-mono-num text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                              {QUORUM_ANDROID_APP_CONFIG.applicationId} · $0 · No store fee
                            </div>
                          </div>
                          <span className="shrink-0 font-mono-num text-[10px] font-semibold px-2 py-0.5 rounded-full border border-[#10B981]/45 bg-[#10B981]/10 text-[var(--accent-positive)]">
                            FREE · DIRECT
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                          Install full-screen QUORUM directly on Android in 1 tap via Chrome below — $0, no app store required, instant updates — or download the Android APK/AAB ZIP.
                        </p>
                      </div>
                    )}

                    {isIOS && appStoreUrl && (
                      <a
                        href={appStoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="app-store-link"
                        onClick={() => triggerAndroidHapticIfAvailable('confirm')}
                        className={`w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#10B981] text-[#04120a] text-xs font-bold hover:bg-[#34D399] transition-colors cursor-pointer no-underline px-4 ${FOCUS_RING_CLASS}`}
                      >
                        <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Download on the App Store</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    )}

                    {!isIOS && !(isAndroid && playStoreUrl) && isInstallable && (
                      <button
                        type="button"
                        data-testid="android-modal-direct-install-btn"
                        onClick={() => void handleDirectInstall()}
                        className={`w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#10B981] text-[#04120a] text-xs font-bold hover:bg-[#34D399] transition-colors cursor-pointer px-4 ${FOCUS_RING_CLASS}`}
                      >
                        {isDesktop ? (
                          <Monitor className="w-4 h-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {isDesktop
                            ? 'Install Desktop App (Chrome / Edge)'
                            : 'Install QUORUM Now (1-Tap)'}
                        </span>
                      </button>
                    )}

                    {downloadStatus && (
                      <div
                        role="status"
                        data-testid="android-download-status"
                        className="rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs text-[var(--accent-positive)]"
                      >
                        {downloadStatus}
                      </div>
                    )}

                    {/* iOS 2-Step Install Sheet */}
                    {isIOS && (
                      <div
                        data-testid="ios-install-sheet"
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            {appStoreUrl
                              ? 'Or add instant web app in Safari'
                              : 'Direct iOS Install — No App Store'}
                          </span>
                          <span className="font-mono-num text-[10px] text-[var(--accent-positive)]">
                            {appStoreUrl ? 'SAFARI PWA' : 'SECURE HTTPS'}
                          </span>
                        </div>

                        <ol className="space-y-2.5">
                          <li className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2.5">
                            <span className="w-7 h-7 rounded-full bg-[#10B981]/15 border border-[#10B981]/40 text-[var(--accent-positive)] font-mono-num text-xs font-bold flex items-center justify-center shrink-0">
                              1
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-[var(--text-primary)]">
                                Tap Share
                              </div>
                              <div className="text-[11px] text-[var(--text-secondary)]">
                                In Safari&apos;s toolbar at the bottom or top
                              </div>
                            </div>
                            <span
                              aria-hidden="true"
                              className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 text-[var(--accent-positive)]"
                            >
                              <Share className="w-4 h-4" />
                            </span>
                          </li>

                          <li className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2.5">
                            <span className="w-7 h-7 rounded-full bg-[#10B981]/15 border border-[#10B981]/40 text-[var(--accent-positive)] font-mono-num text-xs font-bold flex items-center justify-center shrink-0">
                              2
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-[var(--text-primary)]">
                                Tap &ldquo;Add to Home Screen&rdquo;
                              </div>
                              <div className="text-[11px] text-[var(--text-secondary)]">
                                Launches full-screen with zero browser bars
                              </div>
                            </div>
                            <span
                              aria-hidden="true"
                              className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 text-[var(--accent-positive)]"
                            >
                              <Plus className="w-4 h-4" />
                            </span>
                          </li>
                        </ol>
                      </div>
                    )}

                    {/* Android Chrome Install Guide + APK/AAB ZIP shortcut */}
                    {isAndroid && (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--text-primary)]">
                              {promptDismissed
                                ? 'Install via Chrome Menu'
                                : playStoreUrl
                                  ? 'Or install instantly via Chrome'
                                  : '1-Tap Chrome Install Guide'}
                            </span>
                            <span className="font-mono-num text-[10px] text-[var(--accent-positive)]">
                              INSTANT PWA
                            </span>
                          </div>
                          <ol className="space-y-1.5 text-xs text-[var(--text-secondary)] list-decimal list-inside leading-relaxed">
                            <li>
                              Open <strong className="text-[var(--text-primary)]">{displayHost}</strong> in Chrome on Android.
                            </li>
                            <li>
                              Tap <strong className="text-[var(--text-primary)]">Menu (⋮) → Install app</strong> (or{' '}
                              <strong className="text-[var(--text-primary)]">Add to Home screen</strong>).
                            </li>
                            <li>
                              Runs full-screen with bottom navigation, offline shell caching, and home-screen shortcuts.
                            </li>
                          </ol>
                        </div>

                        <button
                          type="button"
                          onClick={() => setActiveTab('download')}
                          className={`w-full min-h-[42px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] text-xs font-medium hover:border-[#10B981] flex items-center justify-center gap-2 cursor-pointer transition-colors ${FOCUS_RING_CLASS}`}
                        >
                          <Download
                            className="w-3.5 h-3.5 text-[var(--accent-positive)] shrink-0"
                            aria-hidden="true"
                          />
                          <span>Download Android APK/AAB ZIP</span>
                        </button>
                      </div>
                    )}

                    {/* Desktop Multi-Platform Hub: Google Play FIRST + iOS Card + Local QR Code */}
                    {isDesktop && (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Google Play Store Card (Primary) */}
                          <div className="rounded-xl border border-[#10B981]/50 bg-[#10B981]/5 p-3.5 flex flex-col justify-between gap-3">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                                  <Smartphone
                                    className="w-3.5 h-3.5 text-[var(--accent-positive)] shrink-0"
                                    aria-hidden="true"
                                  />
                                  {playStoreUrl ? 'Google Play Store' : 'Android (Free Direct)'}
                                </span>
                                <span className="font-mono-num text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full border border-[#10B981]/40 bg-[#10B981]/10 text-[var(--accent-positive)] whitespace-nowrap">
                                  {playStoreUrl ? 'PLAY STORE' : 'FREE · $0'}
                                </span>
                              </div>
                              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                                {playStoreUrl
                                  ? 'Install directly from Google Play or via Chrome PWA on Android.'
                                  : 'Install full-screen in Chrome with zero app-store fees, or grab the Android Studio APK / AAB ZIP.'}
                              </p>
                            </div>
                            {playStoreUrl ? (
                              <a
                                href={playStoreUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid="desktop-play-store-link"
                                className={`min-h-[38px] px-3 rounded-lg bg-[#10B981] text-[#04120a] text-xs font-bold hover:bg-[#34D399] flex items-center justify-center gap-1.5 no-underline transition-colors ${FOCUS_RING_CLASS}`}
                              >
                                <span>Google Play</span>
                                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                            ) : androidApkUrl ? (
                              <a
                                href={androidApkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid="desktop-android-apk-link"
                                className={`min-h-[38px] px-3 rounded-lg bg-[#10B981] text-[#04120a] text-xs font-bold hover:bg-[#34D399] flex items-center justify-center gap-1.5 no-underline transition-colors ${FOCUS_RING_CLASS}`}
                              >
                                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Download APK (.apk)</span>
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setActiveTab('download')}
                                className={`min-h-[38px] px-3 rounded-lg border border-[#10B981]/45 bg-[var(--bg-card)] text-[var(--text-primary)] text-xs font-medium hover:border-[#10B981] flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${FOCUS_RING_CLASS}`}
                              >
                                <Download className="w-3.5 h-3.5 text-[var(--accent-positive)] shrink-0" aria-hidden="true" />
                                <span>Android Studio APK / AAB</span>
                              </button>
                            )}
                          </div>

                          {/* iOS Card */}
                          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 flex flex-col justify-between gap-3">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                                  <Share
                                    className="w-3.5 h-3.5 text-[var(--accent-positive)] shrink-0"
                                    aria-hidden="true"
                                  />
                                  iPhone / iPad (iOS)
                                </span>
                                <span className="font-mono-num text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--accent-positive)] whitespace-nowrap">
                                  {appStoreUrl ? 'APP STORE' : 'NO APP STORE'}
                                </span>
                              </div>
                              {appStoreUrl ? (
                                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                                  Install from the Apple App Store or pin directly via Safari.
                                </p>
                              ) : (
                                <ol className="text-[11px] text-[var(--text-secondary)] space-y-1 list-decimal list-inside leading-relaxed">
                                  <li>
                                    Safari → <strong className="text-[var(--text-primary)]">Tap Share</strong>
                                  </li>
                                  <li>
                                    Tap <strong className="text-[var(--text-primary)]">&ldquo;Add to Home Screen&rdquo;</strong>
                                  </li>
                                </ol>
                              )}
                            </div>
                            {appStoreUrl ? (
                              <a
                                href={appStoreUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid="desktop-app-store-link"
                                className={`min-h-[38px] px-3 rounded-lg border border-[#10B981]/45 bg-[#10B981]/10 text-[var(--accent-positive)] text-xs font-medium hover:bg-[#10B981]/20 flex items-center justify-center gap-1.5 no-underline transition-colors ${FOCUS_RING_CLASS}`}
                              >
                                <span>App Store</span>
                                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                            ) : (
                              <span className="font-mono-num text-[10px] text-[var(--text-secondary)] text-center py-2">
                                Direct HTTPS install · Zero source exposed
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Zero-External-Network Inline QR + Copy Link */}
                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 flex flex-col sm:flex-row items-center gap-4">
                          <LocalQrCode url={mobileInstallUrl} />
                          <div className="min-w-0 flex-1 w-full space-y-2 text-center sm:text-left">
                            <div className="space-y-0.5">
                              <div className="text-xs font-semibold text-[var(--text-primary)]">
                                Scan to open on your phone
                              </div>
                              <div className="text-[11px] text-[var(--text-secondary)]">
                                Rendered 100% locally — zero external QR requests, works offline.
                              </div>
                            </div>
                            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
                              <span className="font-mono-num text-[11px] text-[var(--text-primary)] truncate flex-1 text-left">
                                {mobileInstallUrl}
                              </span>
                              <button
                                type="button"
                                data-testid="android-copy-url-btn"
                                onClick={() => void handleCopy('url', mobileInstallUrl)}
                                className={`shrink-0 min-h-[34px] px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:border-[#10B981] flex items-center gap-1.5 cursor-pointer transition-colors ${FOCUS_RING_CLASS}`}
                              >
                                {copiedKey === 'url' ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-[var(--accent-positive)]" />
                                    <span className="text-[var(--accent-positive)]">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {/* Copyable URL row on mobile (Desktop shows it inside the QR card above) */}
                    {!isDesktop && (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono-num uppercase tracking-wider text-[var(--text-secondary)]">
                            Install Link
                          </div>
                          <div className="font-mono-num text-xs text-[var(--text-primary)] truncate">
                            {mobileInstallUrl}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid="android-copy-url-btn"
                          onClick={() => void handleCopy('url', mobileInstallUrl)}
                          className={`shrink-0 min-h-[40px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-medium text-[var(--text-primary)] hover:border-[#10B981] flex items-center gap-1.5 cursor-pointer transition-colors ${FOCUS_RING_CLASS}`}
                        >
                          {copiedKey === 'url' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[var(--accent-positive)]" />
                              <span className="text-[var(--accent-positive)]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <a
                      href={QUORUM_ANDROID_APP_CONFIG.zipApiDownloadPath}
                      download={QUORUM_ANDROID_APP_CONFIG.zipDownloadFilename}
                      data-testid="android-download-zip-btn"
                      onClick={() => {
                        triggerAndroidHapticIfAvailable('confirm');
                        setDownloadStatus(
                          `Downloading ${QUORUM_ANDROID_APP_CONFIG.zipDownloadFilename} — unzip and open in Android Studio to compile your signed APK or Play Store AAB.`
                        );
                      }}
                      className={`w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#10B981] text-[#04120a] text-xs font-bold hover:bg-[#34D399] transition-colors cursor-pointer no-underline px-4 ${FOCUS_RING_CLASS}`}
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        Download {QUORUM_ANDROID_APP_CONFIG.zipDownloadFilename}
                      </span>
                    </a>

                    {downloadStatus && (
                      <div
                        role="status"
                        data-testid="android-download-status"
                        className="rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs text-[var(--accent-positive)]"
                      >
                        {downloadStatus}
                      </div>
                    )}

                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5 text-[var(--accent-positive)]" />
                          Native Kotlin Android Studio Package
                        </span>
                        <span className="font-mono-num text-[10px] text-[var(--accent-positive)]">
                          22 FILES · READY
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5">
                          <div className="text-[var(--text-secondary)] font-mono-num text-[10px]">
                            PACKAGE ID
                          </div>
                          <div className="font-mono-num text-[var(--text-primary)] mt-0.5 truncate">
                            {QUORUM_ANDROID_APP_CONFIG.applicationId}
                          </div>
                        </div>
                        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5">
                          <div className="text-[var(--text-secondary)] font-mono-num text-[10px]">
                            TARGET SDK
                          </div>
                          <div className="font-mono-num text-[var(--text-primary)] mt-0.5">
                            {QUORUM_ANDROID_APP_CONFIG.supportedAndroidRange}
                          </div>
                        </div>
                      </div>

                      <ol className="space-y-1.5 text-xs text-[var(--text-secondary)] list-decimal list-inside leading-relaxed">
                        <li>
                          Download and unzip{' '}
                          <strong className="text-[var(--text-primary)]">
                            {QUORUM_ANDROID_APP_CONFIG.zipDownloadFilename}
                          </strong>
                          .
                        </li>
                        <li>
                          Open the extracted folder in{' '}
                          <strong className="text-[var(--text-primary)]">Android Studio</strong> and click{' '}
                          <strong className="text-[var(--text-primary)]">Run</strong> on your Android phone, or build an APK via Gradle.
                        </li>
                        <li>
                          Includes hardware-accelerated WebGL (3D Council), mic bridge (Gemini 4 Live), native haptics, and Play Store App Links.
                        </li>
                      </ol>
                    </div>

                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono-num uppercase tracking-wider text-[var(--text-secondary)]">
                          CLI Build Debug APK
                        </div>
                        <code className="font-mono-num text-xs text-[var(--accent-positive)] block truncate mt-0.5">
                          {QUORUM_ANDROID_APP_CONFIG.gradleDebugCommand}
                        </code>
                      </div>
                      <button
                        type="button"
                        data-testid="android-copy-debug-cmd-btn"
                        aria-label="Copy Gradle debug build command"
                        onClick={() =>
                          void handleCopy(
                            'debug',
                            QUORUM_ANDROID_APP_CONFIG.gradleDebugCommand
                          )
                        }
                        className={`shrink-0 min-h-[38px] px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs text-[var(--text-primary)] hover:border-[#10B981] flex items-center gap-1 cursor-pointer ${FOCUS_RING_CLASS}`}
                      >
                        {copiedKey === 'debug' ? (
                          <Check className="w-3.5 h-3.5 text-[var(--accent-positive)]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        )}
                      </button>
                    </div>
                  </>
                )}

                {/* Readiness & Asset Links Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)] font-mono-num text-[11px] text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck
                      className="w-3.5 h-3.5 text-[var(--accent-positive)]"
                      aria-hidden="true"
                    />
                    <span>
                      SW: {serviceWorkerReady ? 'Active' : 'Ready'} ·{' '}
                      {isOnline ? 'Online' : 'Offline'}
                    </span>
                  </span>
                  <a
                    href={QUORUM_ANDROID_APP_CONFIG.assetLinksPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="android-assetlinks-link"
                    className={`inline-flex items-center gap-1 text-[var(--accent-positive)] hover:underline rounded ${FOCUS_RING_CLASS}`}
                  >
                    <span>assetlinks.json</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  if (mode === 'modal-only') {
    return modalNode;
  }

  // Android with Google Play Store URL configured -> direct store CTA + info button
  if (isAndroid && playStoreUrl) {
    return (
      <>
        <div className="flex items-center gap-1.5 w-full">
          <a
            href={playStoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="android-app-install-trigger"
            onClick={() => triggerAndroidHapticIfAvailable('confirm')}
            className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#10B981]/40 bg-[#10B981]/10 text-xs font-medium text-[var(--accent-positive)] hover:bg-[#10B981]/20 transition-colors cursor-pointer no-underline min-h-[44px] lg:min-h-[32px] ${FOCUS_RING_CLASS}`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Download App</span>
            </span>
            <span className="font-mono-num text-[10px] opacity-85 shrink-0">
              PLAY
            </span>
          </a>
          <button
            type="button"
            data-testid="android-hub-info-btn"
            title="More Android install options"
            aria-label="More Android install options"
            onClick={() => openModal('instant')}
            className={`shrink-0 min-h-[44px] lg:min-h-[32px] w-9 lg:w-8 flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer ${FOCUS_RING_CLASS}`}
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        {modalNode}
      </>
    );
  }

  // iOS with Apple App Store URL configured -> direct store CTA + info button
  if (isIOS && appStoreUrl) {
    return (
      <>
        <div className="flex items-center gap-1.5 w-full">
          <a
            href={appStoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="pwa-ios-install-btn"
            onClick={() => triggerAndroidHapticIfAvailable('confirm')}
            className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#10B981]/40 bg-[#10B981]/10 text-xs font-medium text-[var(--accent-positive)] hover:bg-[#10B981]/20 transition-colors cursor-pointer no-underline min-h-[44px] lg:min-h-[32px] ${FOCUS_RING_CLASS}`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Download App</span>
            </span>
            <span className="font-mono-num text-[10px] opacity-85 shrink-0">
              iOS
            </span>
          </a>
          <button
            type="button"
            data-testid="android-hub-info-btn"
            title="Add to Home Screen guide"
            aria-label="Add to Home Screen guide"
            onClick={() => openModal('instant')}
            className={`shrink-0 min-h-[44px] lg:min-h-[32px] w-9 lg:w-8 flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer ${FOCUS_RING_CLASS}`}
          >
            <Share className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        {modalNode}
      </>
    );
  }

  // Native beforeinstallprompt available (Android Chrome or Desktop Chrome/Edge)
  if (isInstallable) {
    return (
      <>
        <div className="flex items-center gap-1.5 w-full">
          <button
            type="button"
            data-testid="pwa-install-btn"
            onClick={() => void handleDirectInstall()}
            className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#10B981]/40 bg-[#10B981]/10 text-xs font-medium text-[var(--accent-positive)] hover:bg-[#10B981]/20 transition-colors cursor-pointer min-h-[44px] lg:min-h-[32px] ${FOCUS_RING_CLASS}`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{buttonCopy.label}</span>
            </span>
            <span className="font-mono-num text-[10px] opacity-85 shrink-0">
              {buttonCopy.badge}
            </span>
          </button>
          <button
            type="button"
            data-testid="android-hub-info-btn"
            title="Download App options & QR code"
            aria-label="Download App options and QR code"
            onClick={() => openModal(isDesktop ? 'instant' : 'download')}
            className={`shrink-0 min-h-[44px] lg:min-h-[32px] w-9 lg:w-8 flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer ${FOCUS_RING_CLASS}`}
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        {modalNode}
      </>
    );
  }

  // Fallback smart trigger: iOS 2-step sheet, Android Chrome guide, or Desktop Download Hub
  return (
    <>
      <button
        type="button"
        data-testid={isIOS ? 'pwa-ios-install-btn' : 'android-app-install-trigger'}
        onClick={() => openModal('instant')}
        className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-md border border-[#10B981]/35 bg-[#10B981]/10 text-[11px] font-medium text-[var(--accent-positive)] hover:bg-[#10B981]/20 transition-colors cursor-pointer min-h-[44px] lg:min-h-[32px] ${FOCUS_RING_CLASS}`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {isIOS ? (
            <Share className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">
            {isDesktop ? 'Download App' : buttonCopy.label}
          </span>
        </span>
        <span className="font-mono-num text-[10px] opacity-90 shrink-0">
          {isDesktop ? 'APP' : buttonCopy.badge}
        </span>
      </button>
      {modalNode}
    </>
  );
};
