import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Share,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import {
  QUORUM_ANDROID_APP_CONFIG,
  resolveAndroidInstallButtonCopy,
  triggerAndroidHapticIfAvailable,
} from '../utils/androidPwaSupport';

export const OPEN_ANDROID_MODAL_EVENT = 'quorum:open-android-modal';

export const PWAInstallButton: React.FC = () => {
  const {
    isInstallable,
    isIOS,
    isAndroid,
    platform,
    hideInstallTrigger,
    serviceWorkerReady,
    install,
  } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'download' | 'instant'>('download');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenRequest = () => {
      setActiveTab(isAndroid ? 'instant' : 'download');
      setModalOpen(true);
    };
    window.addEventListener(OPEN_ANDROID_MODAL_EVENT, onOpenRequest);
    return () => {
      window.removeEventListener(OPEN_ANDROID_MODAL_EVENT, onOpenRequest);
    };
  }, [isAndroid]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  if (hideInstallTrigger) return null;

  const buttonCopy = resolveAndroidInstallButtonCopy(platform);

  const handleDirectInstall = async () => {
    triggerAndroidHapticIfAvailable('confirm');
    const accepted = await install();
    if (accepted) {
      setDownloadStatus('QUORUM installed directly to your home screen.');
      setModalOpen(false);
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

  const modalNode =
    modalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quorum-android-modal-title"
            data-testid="android-app-modal"
            className="fixed inset-0 z-[220] flex items-center justify-center bg-black/75 backdrop-blur-[2px] p-4"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#242422] bg-[#141413] text-[#F5F5F3] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#242422]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4 text-[#10B981]" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="quorum-android-modal-title"
                      className="text-sm font-semibold tracking-tight truncate"
                    >
                      Download QUORUM for Android
                    </h3>
                    <p className="font-mono-num text-[11px] text-[#A1A09A] truncate">
                      {QUORUM_ANDROID_APP_CONFIG.applicationId} · v
                      {QUORUM_ANDROID_APP_CONFIG.versionName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="android-modal-close-btn"
                  aria-label="Close Android download dialog"
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-lg text-[#A1A09A] hover:text-[#F5F5F3] hover:bg-[#1C1C1A] min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="px-5 pt-4">
                <div
                  role="tablist"
                  aria-label="Android download options"
                  className="grid grid-cols-2 gap-1 p-1 rounded-lg border border-[#242422] bg-[#0D0D0C]"
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="android-tab-download"
                    aria-selected={activeTab === 'download'}
                    onClick={() => setActiveTab('download')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      activeTab === 'download'
                        ? 'bg-[#1C1C1A] text-[#F5F5F3] border border-[#10B981]/40'
                        : 'text-[#A1A09A] hover:text-[#F5F5F3] border border-transparent'
                    }`}
                  >
                    Download ZIP (APK / AAB)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="android-tab-instant"
                    aria-selected={activeTab === 'instant'}
                    onClick={() => setActiveTab('instant')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      activeTab === 'instant'
                        ? 'bg-[#1C1C1A] text-[#F5F5F3] border border-[#10B981]/40'
                        : 'text-[#A1A09A] hover:text-[#F5F5F3] border border-transparent'
                    }`}
                  >
                    Instant Phone Install
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4">
                {activeTab === 'download' ? (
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
                      className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#10B981] text-[#04120a] text-xs font-bold hover:bg-[#34D399] transition-colors cursor-pointer no-underline px-4"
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
                        className="rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs text-[#10B981]"
                      >
                        {downloadStatus}
                      </div>
                    )}

                    <div className="rounded-xl border border-[#242422] bg-[#0D0D0C] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F5F5F3] flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5 text-[#10B981]" />
                          Native Kotlin Android Studio Package
                        </span>
                        <span className="font-mono-num text-[10px] text-[#10B981]">
                          22 FILES · READY
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded-lg border border-[#242422] bg-[#141413] p-2.5">
                          <div className="text-[#6E6D68] font-mono-num text-[10px]">
                            PACKAGE ID
                          </div>
                          <div className="font-mono-num text-[#F5F5F3] mt-0.5 truncate">
                            {QUORUM_ANDROID_APP_CONFIG.applicationId}
                          </div>
                        </div>
                        <div className="rounded-lg border border-[#242422] bg-[#141413] p-2.5">
                          <div className="text-[#6E6D68] font-mono-num text-[10px]">
                            TARGET SDK
                          </div>
                          <div className="font-mono-num text-[#F5F5F3] mt-0.5">
                            {QUORUM_ANDROID_APP_CONFIG.supportedAndroidRange}
                          </div>
                        </div>
                      </div>

                      <ol className="space-y-1.5 text-xs text-[#A1A09A] list-decimal list-inside leading-relaxed">
                        <li>
                          Download and unzip{' '}
                          <strong className="text-[#F5F5F3]">
                            {QUORUM_ANDROID_APP_CONFIG.zipDownloadFilename}
                          </strong>
                          .
                        </li>
                        <li>
                          Open the extracted folder in{' '}
                          <strong className="text-[#F5F5F3]">Android Studio</strong> and click{' '}
                          <strong className="text-[#F5F5F3]">Run</strong> on your Android phone, or build an APK via Gradle.
                        </li>
                        <li>
                          Includes hardware-accelerated WebGL (3D Council), mic bridge (Gemini 4 Live), native haptics, and Play Store App Links.
                        </li>
                      </ol>
                    </div>

                    <div className="rounded-xl border border-[#242422] bg-[#0D0D0C] p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#6E6D68]">
                          CLI Build Debug APK
                        </div>
                        <code className="font-mono-num text-xs text-[#10B981] block truncate mt-0.5">
                          {QUORUM_ANDROID_APP_CONFIG.gradleDebugCommand}
                        </code>
                      </div>
                      <button
                        type="button"
                        data-testid="android-copy-debug-cmd-btn"
                        onClick={() =>
                          void handleCopy(
                            'debug',
                            QUORUM_ANDROID_APP_CONFIG.gradleDebugCommand
                          )
                        }
                        className="shrink-0 min-h-[36px] px-2.5 rounded-lg border border-[#242422] bg-[#141413] text-xs text-[#F5F5F3] hover:border-[#10B981] flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'debug' ? (
                          <Check className="w-3.5 h-3.5 text-[#10B981]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#A1A09A]" />
                        )}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {isInstallable && (
                      <button
                        type="button"
                        data-testid="android-modal-direct-install-btn"
                        onClick={() => void handleDirectInstall()}
                        className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#10B981] text-[#04120a] text-xs font-bold hover:bg-[#34D399] transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>Install QUORUM Now (1-Tap)</span>
                      </button>
                    )}

                    <div className="rounded-xl border border-[#242422] bg-[#0D0D0C] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F5F5F3]">
                          {isIOS
                            ? 'Install on iPhone / iPad (Safari)'
                            : 'No Android Studio Needed — Install via Chrome'}
                        </span>
                        <span className="font-mono-num text-[10px] text-[#10B981]">
                          INSTANT PWA
                        </span>
                      </div>
                      {isIOS ? (
                        <ol className="space-y-1.5 text-xs text-[#A1A09A] list-decimal list-inside leading-relaxed">
                          <li>
                            Tap the <strong className="text-[#F5F5F3]">Share</strong> button in Safari.
                          </li>
                          <li>
                            Tap <strong className="text-[#F5F5F3]">Add to Home Screen</strong>.
                          </li>
                          <li>
                            Tap <strong className="text-[#F5F5F3]">Add</strong> to run QUORUM full-screen.
                          </li>
                        </ol>
                      ) : (
                        <ol className="space-y-1.5 text-xs text-[#A1A09A] list-decimal list-inside leading-relaxed">
                          <li>
                            Open <strong className="text-[#F5F5F3]">quorums.ai.studio</strong> in Chrome on your Android phone.
                          </li>
                          <li>
                            Tap <strong className="text-[#F5F5F3]">⋮ Menu → Install app</strong> (or <strong className="text-[#F5F5F3]">Add to Home screen</strong>).
                          </li>
                          <li>
                            Launches full-screen like a native app with bottom navigation, offline shell caching, and home-screen shortcuts.
                          </li>
                        </ol>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#242422] bg-[#0D0D0C] p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#6E6D68]">
                          Open on Android Phone
                        </div>
                        <div className="font-mono-num text-xs text-[#F5F5F3] truncate">
                          {QUORUM_ANDROID_APP_CONFIG.canonicalUrl}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="android-copy-url-btn"
                        onClick={() =>
                          void handleCopy('url', QUORUM_ANDROID_APP_CONFIG.canonicalUrl)
                        }
                        className="shrink-0 min-h-[36px] px-3 rounded-lg border border-[#242422] bg-[#141413] text-xs font-medium text-[#F5F5F3] hover:border-[#10B981] flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        {copiedKey === 'url' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                            <span className="text-[#10B981]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#A1A09A]" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}

                {/* Readiness & API Download Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#242422] font-mono-num text-[11px] text-[#A1A09A]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
                    <span>
                      SW: {serviceWorkerReady ? 'Active' : 'Ready'} ·{' '}
                      {isOnline ? 'Online' : 'Offline'}
                    </span>
                  </span>
                  <a
                    href={QUORUM_ANDROID_APP_CONFIG.assetLinksPath}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="android-assetlinks-link"
                    className="inline-flex items-center gap-1 text-[#10B981] hover:underline"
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

  if (isInstallable) {
    return (
      <>
        <div className="flex items-center gap-1.5 w-full">
          <button
            type="button"
            data-testid="pwa-install-btn"
            onClick={() => void handleDirectInstall()}
            className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#10B981]/40 bg-[#10B981]/10 text-xs font-medium text-[#10B981] hover:bg-[#10B981]/20 transition-colors cursor-pointer min-h-[44px] lg:min-h-[32px]"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{buttonCopy.label}</span>
            </span>
            <span className="font-mono-num text-[10px] opacity-80 shrink-0">
              {buttonCopy.badge}
            </span>
          </button>
          <button
            type="button"
            data-testid="android-hub-info-btn"
            title="Download Android Studio project (.zip)"
            aria-label="Download Android project ZIP"
            onClick={() => {
              setActiveTab('download');
              setModalOpen(true);
            }}
            className="shrink-0 min-h-[44px] lg:min-h-[32px] w-9 lg:w-8 flex items-center justify-center rounded-md border border-[#242422] bg-[#141413] text-[#A1A09A] hover:text-[#F5F5F3] hover:border-[#10B981] transition-colors cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        {modalNode}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        data-testid={isIOS ? 'pwa-ios-install-btn' : 'android-app-install-trigger'}
        onClick={() => {
          triggerAndroidHapticIfAvailable('light');
          setActiveTab(isIOS ? 'instant' : 'download');
          setModalOpen(true);
        }}
        className="w-full flex items-center justify-between gap-1.5 px-2 py-2 rounded-md border border-[#10B981]/35 bg-[#10B981]/10 text-[11px] font-medium text-[#10B981] hover:bg-[#10B981]/20 transition-colors cursor-pointer min-h-[44px] lg:min-h-[32px]"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {isIOS ? (
            <Share className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{buttonCopy.label}</span>
        </span>
        <span className="font-mono-num text-[10px] opacity-90 shrink-0">
          {buttonCopy.badge}
        </span>
      </button>
      {modalNode}
    </>
  );
};
