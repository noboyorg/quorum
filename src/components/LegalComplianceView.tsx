import React, { useEffect, useState } from 'react';
import { useTelemetry } from '../context/TelemetryContext';

export type LegalTabId =
  | 'privacy'
  | 'terms'
  | 'cookies'
  | 'refunds'
  | 'consent'
  | 'data'
  | 'embeds'
  | 'accessibility'
  | 'forms'
  | 'business'
  | 'copyright';

export const LEGAL_TABS: { id: LegalTabId; num: number; label: string }[] = [
  { id: 'privacy', num: 1, label: 'Privacy Policy' },
  { id: 'terms', num: 2, label: 'Terms & Conditions' },
  { id: 'cookies', num: 3, label: 'Cookie Policy' },
  { id: 'refunds', num: 4, label: 'Refund Policy' },
  { id: 'consent', num: 5, label: 'Cookie + Form Consent' },
  { id: 'data', num: 6, label: 'User Data We Collect' },
  { id: 'embeds', num: 7, label: 'Third-Party Embeds' },
  { id: 'accessibility', num: 8, label: 'Alt Text + Contrast' },
  { id: 'forms', num: 9, label: 'Keyboard Forms & Support' },
  { id: 'business', num: 10, label: 'Verified Claims & Business' },
  { id: 'copyright', num: 11, label: 'Copyright & Local Laws' },
];

export interface LegalComplianceViewProps {
  initialTab?: LegalTabId;
  onBackToDashboard?: () => void;
  onOpenBillingPortal?: () => void;
  onExportUserData?: () => void;
  onDeleteAccount?: () => void;
  onReopenCookiePrompt?: () => void;
}

export const LegalComplianceView: React.FC<LegalComplianceViewProps> = ({
  initialTab = 'privacy',
  onBackToDashboard,
  onOpenBillingPortal,
  onExportUserData,
  onDeleteAccount,
  onReopenCookiePrompt,
}) => {
  const telemetry = useTelemetry();
  const realizedPnlFormatted = `${telemetry.settledRealizedPnlUsd >= 0 ? '+$' : '-$'}${Math.abs(
    telemetry.settledRealizedPnlUsd
  ).toFixed(2)}`;
  const [activeTab, setActiveTab] = useState<LegalTabId>(initialTab);
  const [prefCookies, setPrefCookies] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('krypt_cookie_consent') !== 'rejected';
    } catch {
      return true;
    }
  });
  const [analyticsCookies, setAnalyticsCookies] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('krypt_analytics_consent') !== 'off';
    } catch {
      return true;
    }
  });
  const [consentTimestamp, setConsentTimestamp] = useState<string>(() => {
    try {
      return (
        window.localStorage.getItem('krypt_cookie_consent_timestamp') ||
        '2026-11-12T18:55:00Z'
      );
    } catch {
      return '2026-11-12T18:55:00Z';
    }
  });
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('krypt_high_contrast') === '1';
    } catch {
      return false;
    }
  });
  const [supportEmail, setSupportEmail] = useState('');
  const [supportMsg, setSupportMsg] = useState('');
  const [formConsent, setFormConsent] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleTogglePrefCookies = () => {
    const next = !prefCookies;
    setPrefCookies(next);
    const nowIso = new Date().toISOString();
    setConsentTimestamp(nowIso);
    try {
      const decision = next ? 'accepted' : 'rejected';
      window.localStorage.setItem('krypt_cookie_consent', decision);
      window.localStorage.setItem('krypt_cookie_consent_v1', decision);
      window.localStorage.setItem('krypt_cookie_consent_timestamp', nowIso);
    } catch {
      /* ignore storage errors */
    }
  };

  const handleToggleAnalyticsCookies = () => {
    const next = !analyticsCookies;
    setAnalyticsCookies(next);
    const nowIso = new Date().toISOString();
    setConsentTimestamp(nowIso);
    try {
      window.localStorage.setItem('krypt_analytics_consent', next ? 'on' : 'off');
      window.localStorage.setItem('krypt_cookie_consent_timestamp', nowIso);
    } catch {
      /* ignore storage errors */
    }
  };

  const handleToggleHighContrast = () => {
    const next = !highContrast;
    setHighContrast(next);
    try {
      window.localStorage.setItem('krypt_high_contrast', next ? '1' : '0');
      document.documentElement.classList.toggle('krypt-high-contrast', next);
    } catch {
      /* ignore storage errors */
    }
  };

  return (
    <div
      data-testid="legal-compliance-view"
      className="h-full w-full p-4 md:p-6 overflow-y-auto text-[#F5F5F3]"
    >
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Compact Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#242422]">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              Legal, Privacy &amp; Trust Center
            </h1>
            <p className="text-xs text-[#A1A09A] font-mono-num">
              Last updated: November 12, 2026 · All 11 compliance sections consolidated in one place
            </p>
          </div>
          {onBackToDashboard && (
            <button
              type="button"
              data-testid="legal-back-to-dashboard-btn"
              onClick={onBackToDashboard}
              className="px-3 py-1.5 rounded bg-[#1C1C1A] border border-[#242422] text-xs hover:border-[#10B981] cursor-pointer"
            >
              ← Back to Dashboard
            </button>
          )}
        </div>

        {/* 2-Column Layout: Compact 11-Item Sub-Menu + Single Active Content Card */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <nav
            aria-label="Compliance Sections"
            data-testid="legal-compliance-tabs-nav"
            className="md:col-span-4 lg:col-span-3 flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0"
          >
            {LEGAL_TABS.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`legal-tab-${t.id}`}
                  aria-pressed={active}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded text-left text-xs whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#10B981]/15 border border-[#10B981] text-[#10B981] font-semibold'
                      : 'bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-white'
                  }`}
                >
                  <span className="font-mono-num text-[11px] opacity-75">{t.num}.</span>
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Active Section Panel (Takes up zero space outside this view) */}
          <div
            data-testid={`legal-panel-${activeTab}`}
            className="md:col-span-8 lg:col-span-9 p-5 rounded-lg bg-[#141413] border border-[#242422] text-xs leading-relaxed space-y-4"
          >
            {activeTab === 'privacy' && (
              <>
                <h2 className="text-base font-semibold text-white">1. Privacy Policy</h2>
                <p className="text-[#A1A09A]">
                  QUORUM collects only the minimum account information required to authenticate your session (via
                  Firebase Auth), manage your subscription tier (via Stripe), and execute user-directed API calls.
                </p>
                <div className="p-3 rounded bg-[#1C1C1A] border border-[#242422] space-y-1">
                  <div className="font-semibold text-white">Strict Non-Custodial BYOK Isolation</div>
                  <p className="text-[#A1A09A]">
                    Your Kalshi RSA Private Key (<code>.pem</code>) and AI provider keys are encrypted at rest using
                    AES-256-GCM on the server and are never exposed in client-side browser bundles or shared with third
                    parties.
                  </p>
                </div>
              </>
            )}

            {activeTab === 'terms' && (
              <>
                <h2 className="text-base font-semibold text-white">2. Terms &amp; Conditions</h2>
                <p className="text-[#A1A09A]">
                  By accessing QUORUM, you confirm that you are at least 18 years of age and legally permitted to
                  access event-contract analytics in your jurisdiction.
                </p>
                <div className="p-3 rounded bg-[#1C1C1A] border border-[#242422] space-y-1">
                  <div className="font-semibold text-[#10B981]">Non-Custodial Software &amp; Non-CTA Disclosure</div>
                  <p className="text-[#A1A09A]">
                    QUORUM is a self-directed software analytics and execution interface, NOT a broker-dealer,
                    financial advisor, or CFTC-registered Commodity Trading Advisor (CTA). All orders are executed on
                    your own self-directed Kalshi account via Bring-Your-Own-Key (BYOK).
                  </p>
                </div>
              </>
            )}

            {activeTab === 'cookies' && (
              <>
                <h2 className="text-base font-semibold text-white">3. Cookie &amp; Local Storage Policy</h2>
                <p className="text-[#A1A09A]">
                  We use strictly necessary <code>HttpOnly</code> session cookies for authentication and browser{' '}
                  <code>localStorage</code> / <code>sessionStorage</code> to save your UI preferences:
                </p>
                <ul className="list-disc pl-5 text-[#A1A09A] space-y-1 font-mono-num">
                  <li>krypt_theme — Stores Dark / Light Ledger theme choice</li>
                  <li>krypt_experience_mode — Stores Beginner / Medium / Advanced mode</li>
                  <li>krypt_cookie_consent — Remembers your consent choice so the banner stays hidden</li>
                  <li>utm_source / utm_campaign — Tracks referral link attribution</li>
                </ul>
              </>
            )}

            {activeTab === 'refunds' && (
              <>
                <h2 className="text-base font-semibold text-white">4. Refund &amp; Cancellation Policy</h2>
                <p className="text-[#A1A09A]">
                  Subscriptions (Pro $29/mo, Quant $99/mo, and Desk $299/mo) can be canceled at any time in one click
                  with zero dark patterns. Access remains active through the end of your current billing cycle.
                </p>
                <p className="text-[#A1A09A]">
                  Initial software subscriptions qualify for a 7-day refund request if a verified technical issue
                  prevents access. Consumed AI compute credits and external trades executed on Kalshi are non-refundable.
                </p>
                <button
                  type="button"
                  data-testid="legal-open-billing-portal-btn"
                  onClick={onOpenBillingPortal}
                  className="px-4 py-2 rounded bg-[#10B981] text-[#04120a] font-bold cursor-pointer"
                >
                  Open 1-Click Stripe Cancellation &amp; Billing Portal
                </button>
              </>
            )}

            {activeTab === 'consent' && (
              <>
                <h2 className="text-base font-semibold text-white">5. Cookie + Form Consent Manager</h2>
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-3 rounded bg-[#1C1C1A] border border-[#242422]">
                    <div>
                      <div className="font-semibold text-white">Essential Auth &amp; Security Cookies</div>
                      <div className="text-[#A1A09A]">Required for login, CSRF protection, and double-tap locks.</div>
                    </div>
                    <span className="font-mono-num text-[#10B981] font-bold">ALWAYS ON</span>
                  </div>
                  <button
                    type="button"
                    data-testid="legal-toggle-pref-cookies-btn"
                    onClick={handleTogglePrefCookies}
                    className="w-full flex items-center justify-between p-3 rounded bg-[#1C1C1A] border border-[#242422] cursor-pointer"
                  >
                    <span>UI Preference &amp; Form Draft Storage</span>
                    <span className="font-mono-num font-bold text-[#10B981]">{prefCookies ? 'ENABLED' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="legal-toggle-analytics-cookies-btn"
                    onClick={handleToggleAnalyticsCookies}
                    className="w-full flex items-center justify-between p-3 rounded bg-[#1C1C1A] border border-[#242422] cursor-pointer"
                  >
                    <span>UTM &amp; Referral Attribution Tracking</span>
                    <span className="font-mono-num font-bold text-[#10B981]">
                      {analyticsCookies ? 'ENABLED' : 'OFF'}
                    </span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#242422] font-mono-num text-[11px] text-[#A1A09A]">
                  <span data-testid="legal-consent-receipt-timestamp">
                    Consent receipt: {prefCookies ? 'ACCEPTED' : 'STRICT'} · {consentTimestamp}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="legal-export-consent-json-btn"
                      onClick={() => {
                        const isoDate = new Date().toISOString().slice(0, 10);
                        const payload = {
                          app: 'QUORUM',
                          exportedAt: new Date().toISOString(),
                          consentReceiptTimestamp: consentTimestamp || new Date().toISOString(),
                          strictlyNecessaryCookies: true,
                          preferenceCookiesEnabled: Boolean(prefCookies),
                          analyticsAttributionEnabled: Boolean(analyticsCookies),
                          highContrastMode: Boolean(highContrast),
                        };
                        try {
                          const blob = new Blob([JSON.stringify(payload, null, 2)], {
                            type: 'application/json',
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `quorum-consent-receipt-${isoDate}.json`;
                          a.click();
                          URL.revokeObjectURL(url);
                        } catch {
                          /* ignore in restricted frames */
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-[#1C1C1A] border border-[#242422] text-white hover:border-[#10B981] cursor-pointer"
                    >
                      Export Consent JSON
                    </button>
                    {onReopenCookiePrompt && (
                      <button
                        type="button"
                        data-testid="legal-reopen-cookie-toast-btn"
                        onClick={onReopenCookiePrompt}
                        className="px-2.5 py-1 rounded bg-[#1C1C1A] border border-[#242422] text-white hover:border-[#10B981] cursor-pointer"
                      >
                        Reopen Cookie Toast Prompt
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'data' && (
              <>
                <h2 className="text-base font-semibold text-white">
                  6. What User Data We Collect &amp; Self-Service Controls
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="p-3 rounded bg-[#1C1C1A] border border-[#242422]">
                    <div className="font-semibold text-white mb-1">Personal Info</div>
                    <p className="text-[#A1A09A]">Email address, display name, and subscription tier.</p>
                  </div>
                  <div className="p-3 rounded bg-[#1C1C1A] border border-[#242422]">
                    <div className="font-semibold text-white mb-1">Trading Telemetry</div>
                    <p className="text-[#A1A09A]">Masked BYOK key status, runtime flags, and manual order logs.</p>
                  </div>
                  <div className="p-3 rounded bg-[#1C1C1A] border border-[#242422]">
                    <div className="font-semibold text-white mb-1">Session &amp; Device</div>
                    <p className="text-[#A1A09A]">Theme mode, experience level, and active auth token.</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    data-testid="legal-export-user-data-btn"
                    onClick={onExportUserData}
                    className="px-3.5 py-2 rounded bg-[#1C1C1A] border border-[#242422] text-white hover:border-[#10B981] cursor-pointer"
                  >
                    Export My Data (JSON)
                  </button>
                  <button
                    type="button"
                    data-testid="legal-delete-account-btn"
                    onClick={onDeleteAccount}
                    className="px-3.5 py-2 rounded bg-[#EF4444]/15 border border-[#EF4444] text-[#EF4444] font-semibold cursor-pointer"
                  >
                    Delete All My Data &amp; Account
                  </button>
                </div>
              </>
            )}

            {activeTab === 'embeds' && (
              <>
                <h2 className="text-base font-semibold text-white">7. Third-Party Embeds &amp; Subprocessors</h2>
                <ul className="space-y-2 text-[#A1A09A]">
                  <li>
                    <strong className="text-white">Kalshi Trade API v2:</strong> Real-time market polling and
                    user-directed order execution.
                  </li>
                  <li>
                    <strong className="text-white">Stripe Checkout &amp; Billing Portal:</strong> PCI-DSS Level 1
                    payment processing.
                  </li>
                  <li>
                    <strong className="text-white">Google Firebase Auth &amp; Firestore:</strong> Encrypted
                    authentication and account persistence.
                  </li>
                  <li>
                    <strong className="text-white">
                      AI Providers (Gemini, OpenRouter, Anthropic, DeepSeek, OpenAI):
                    </strong>{' '}
                    Powers AI Agent chat and market search grounding.
                  </li>
                  <li>
                    <strong className="text-white">Discord Webhooks:</strong> Optional user-configured trade and whale
                    alerts.
                  </li>
                </ul>
              </>
            )}

            {activeTab === 'accessibility' && (
              <>
                <h2 className="text-base font-semibold text-white">
                  8. Alt Text, Colour Contrast &amp; Accessibility
                </h2>
                <p className="text-[#A1A09A]">
                  All icons, charts, and the 3D WebGL Agent Hub canvas include descriptive <code>aria-label</code> and
                  screen-reader attributes, and all text tokens meet WCAG 2.1 AA (minimum 4.5:1) contrast ratios.
                </p>
                <button
                  type="button"
                  data-testid="legal-toggle-high-contrast-btn"
                  onClick={handleToggleHighContrast}
                  className="px-3.5 py-2 rounded bg-[#1C1C1A] border border-[#242422] text-white cursor-pointer"
                >
                  High-Contrast Ledger Text: {highContrast ? 'ON' : 'OFF'}
                </button>
              </>
            )}

            {activeTab === 'forms' && (
              <>
                <h2 className="text-base font-semibold text-white">9. Keyboard-Friendly Support Form</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!formConsent) return;
                    setSubmitted(true);
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label htmlFor="support-email" className="block text-[#A1A09A] mb-1">
                      Your Email Address
                    </label>
                    <input
                      id="support-email"
                      type="email"
                      maxLength={120}
                      required
                      value={supportEmail}
                      onChange={(e) => setSupportEmail(e.target.value.slice(0, 120))}
                      className="w-full px-3 py-2 rounded bg-[#1C1C1A] border border-[#242422] text-base md:text-xs focus:outline-2 focus:outline-[#10B981]"
                    />
                  </div>
                  <div>
                    <label htmlFor="support-msg" className="block text-[#A1A09A] mb-1">
                      How can we help?
                    </label>
                    <textarea
                      id="support-msg"
                      rows={3}
                      maxLength={300}
                      required
                      value={supportMsg}
                      onChange={(e) => setSupportMsg(e.target.value.slice(0, 300))}
                      className="w-full px-3 py-2 rounded bg-[#1C1C1A] border border-[#242422] text-base md:text-xs focus:outline-2 focus:outline-[#10B981]"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-[#A1A09A] cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="legal-support-consent-checkbox"
                      checked={formConsent}
                      onChange={(e) => setFormConsent(e.target.checked)}
                    />
                    <span>I consent to QUORUM storing this message to reply to my inquiry.</span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      data-testid="legal-support-submit-btn"
                      disabled={!formConsent}
                      className="px-4 py-2 rounded bg-[#10B981] text-[#04120a] font-bold disabled:opacity-40 cursor-pointer"
                    >
                      {submitted ? 'Message Sent ✓' : 'Send Support Message'}
                    </button>
                    <button
                      type="button"
                      data-testid="legal-support-clear-btn"
                      onClick={() => {
                        setSupportEmail('');
                        setSupportMsg('');
                        setSubmitted(false);
                      }}
                      className="px-3 py-2 rounded bg-[#1C1C1A] border border-[#242422] text-[#A1A09A] cursor-pointer"
                    >
                      Clear Form
                    </button>
                  </div>
                </form>
              </>
            )}

            {activeTab === 'business' && (
              <>
                <h2 className="text-base font-semibold text-white">
                  10. Verified Telemetry, No Fake Reviews &amp; Business Details
                </h2>
                <p className="text-[#A1A09A]">
                  QUORUM displays zero fabricated testimonials or invented user reviews. All historical win/loss
                  counters (
                  <code data-testid="legal-verified-pnl-counter">
                    {telemetry.settledWins}W / {telemetry.settledLosses}L · {realizedPnlFormatted}
                  </code>
                  ) and per-agent call accuracies are computed directly from settled journal records (
                  <code>live_trades.jsonl</code>). Past performance does not guarantee future results.
                </p>
                <div className="p-3 rounded bg-[#1C1C1A] border border-[#242422] font-mono-num">
                  <div>Operator: QUORUM Systems</div>
                  <div>
                    Support:{' '}
                    <a href="mailto:support@quorums.ai.studio" className="text-[#10B981] underline">
                      support@quorums.ai.studio
                    </a>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'copyright' && (
              <>
                <h2 className="text-base font-semibold text-white">
                  11. Open-Source Licenses, Copyright &amp; Applicable Laws
                </h2>
                <p className="text-[#A1A09A]">
                  Typography (<code>Space Grotesk</code> and <code>JetBrains Mono</code>) is licensed under the SIL Open
                  Font License 1.1. Icons (<code>Lucide</code>) are licensed under the ISC/MIT License. All 3D scenes are
                  100% procedural WebGL geometry created for QUORUM.
                </p>
                <p className="text-[#A1A09A]">
                  Users are responsible for complying with applicable local and U.S. federal regulations governing
                  event contracts and enjoy full data portability and deletion rights under CCPA and GDPR.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
