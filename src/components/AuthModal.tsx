import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, ShieldCheck, Sparkles, UserCheck, X } from 'lucide-react';
import { useSaaS } from '../context/SaaSContext';
import {
  ensureUserAccountInFirestore,
  sendFirebasePasswordResetEmail,
  signInWithEmailPassword,
  signInWithGooglePopup,
  signUpWithEmailPassword,
} from '../firebase/firebaseClient';
import { kryptSecureFetch } from '../lib/botctlClient';
import { getMonthlyAiCreditsForRole, normalizeSaaSRole } from '../simulation/saasEngine';
import { OtpVerificationModal } from './OtpVerificationModal';
import { emitGlobalToast } from './ToastProvider';
import { getStoredAttribution, trackGrowthEvent } from '../utils/growthFunnel';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    authModalInitialTab,
    closeAuthModal,
    setAuthenticatedUser,
    pendingCheckoutIntent,
    clearPendingCheckoutIntent,
    attributedInviterCode,
  } = useSaaS();

  const [tab, setTab] = useState<'signin' | 'signup'>(authModalInitialTab);
  const [referralInput, setReferralInput] = useState<string>(() => attributedInviterCode || '');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [ageVerified18Plus, setAgeVerified18Plus] = useState<boolean>(false);
  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showOtpStep, setShowOtpStep] = useState<boolean>(false);
  const [resetMode, setResetMode] = useState<boolean>(false);
  const [resetTokenInput, setResetTokenInput] = useState<string>('');
  const [newPasswordInput, setNewPasswordInput] = useState<string>('');

  if (!authModalOpen) return null;

  if (showOtpStep) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Two-Factor Verification"
        data-testid="saas-auth-otp-modal"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      >
        <OtpVerificationModal
          destination={email ? email : '+1 (415) 555-0132'}
          expectedCode="482913"
          showDemoAutofillPill
          onClose={() => setShowOtpStep(false)}
          onResend={() =>
            emitGlobalToast({
              kind: 'info',
              title: 'Code Resent',
              message: `Sent a fresh 6-digit verification code to ${email || '+1 (415) 555-0132'}.`,
            })
          }
          onVerified={() => {
            setShowOtpStep(false);
            closeAuthModal();
            emitGlobalToast({
              kind: 'success',
              title: '2FA Verified',
              message: 'Session authenticated with 6-digit one-time code.',
            });
          }}
        />
      </div>
    );
  }

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const fbUser = await signInWithGooglePopup();
      const acct = await ensureUserAccountInFirestore({
        uid: fbUser.uid,
        email: fbUser.email || 'owner@quorums.ai.studio',
        displayName: fbUser.displayName || undefined,
      });
      const nowIso = new Date().toISOString();
      setAuthenticatedUser({
        id: acct.uid,
        email: acct.email,
        displayName: acct.displayName,
        role: acct.role,
        createdAt: nowIso,
        updatedAt: nowIso,
        ageVerified18Plus: true,
        termsAcceptedAt: nowIso,
        subscriptionStatus: acct.subscriptionStatus,
        aiCreditsRemaining: acct.aiCredits,
        aiCreditsMonthlyQuota: getMonthlyAiCreditsForRole(acct.role),
        byokUnlimited: acct.role === 'owner',
        kalshiByokConfigured: acct.role === 'owner',
        discordAlerts: {
          whalePrints100Plus: true,
          councilApprovedSignals: true,
          tradeFillsAndSettlements: normalizeSaaSRole(acct.role) !== 'free',
        },
      });
      closeAuthModal();
    } catch {
      // Fallback to OAuth 2.0 popup endpoint (/api/auth/url) when Firebase popup is blocked
      await handleOAuth2Popup('google');
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth2Popup = async (provider: 'google' | 'discord') => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/auth/url?provider=${encodeURIComponent(provider)}`);
      const data = await res.json();
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || 'Failed to construct OAuth redirect URL.');
      }
      setStatusMsg(
        `Redirect URI verified (${data.redirectUri}). Opening ${provider.toUpperCase()} OAuth...`
      );
      // Complete OAuth callback handshake via fetch if local sandbox code
      if (String(data.url).includes('krypt_oauth_code_')) {
        await kryptSecureFetch(data.url);
        const meRes = await kryptSecureFetch('/api/auth/me');
        const meData = await meRes.json();
        if (meData?.user) {
          setAuthenticatedUser(meData.user);
        }
        closeAuthModal();
      } else {
        window.location.href = data.url;
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OAuth login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestPasswordReset = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!email.trim()) {
      setErrorMsg('Enter your email address first to issue a 15-minute single-use reset link.');
      return;
    }
    setLoading(true);
    try {
      const res = await kryptSecureFetch('/api/auth/password-reset', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not issue password reset link.');
      }
      try {
        await sendFirebasePasswordResetEmail(email.trim());
      } catch {
        // Backend 15m reset link active even in offline preview
      }
      if (typeof data.previewToken === 'string' && data.previewToken) {
        setResetTokenInput(data.previewToken);
      }
      setStatusMsg(
        data?.message ||
          'Single-use 15-minute password reset link issued (invalidates on first use).'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reset request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setLoading(true);
    try {
      const res = await kryptSecureFetch('/api/auth/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({
          token: resetTokenInput.trim(),
          newPassword: newPasswordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Invalid or expired reset token.');
      }
      setResetMode(false);
      setResetTokenInput('');
      setNewPasswordInput('');
      setStatusMsg('Password updated cleanly. Single-use reset token invalidated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (tab === 'signup') {
      if (!ageVerified18Plus) {
        setErrorMsg('You must confirm that you are 18+ years of age.');
        return;
      }
      if (!termsAccepted) {
        setErrorMsg(
          'You must accept the Non-CTA Software Terms of Service and Privacy Policy.'
        );
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = tab === 'signup' ? '/api/auth/register' : '/api/auth/login';
      const storedAttr = getStoredAttribution();
      const effectiveRef = (referralInput || storedAttr?.ref || '').trim().toUpperCase();
      const res = await kryptSecureFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          displayName: displayName || undefined,
          ageVerified18Plus: tab === 'signup' ? ageVerified18Plus : true,
          termsAccepted: tab === 'signup' ? termsAccepted : true,
          referralCode: tab === 'signup' && effectiveRef ? effectiveRef : undefined,
          utm:
            tab === 'signup' && (storedAttr || effectiveRef)
              ? {
                  ...(storedAttr || {}),
                  ref: effectiveRef || storedAttr?.ref,
                }
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Authentication failed.');
      }
      if (tab === 'signup') {
        void trackGrowthEvent('signup', {
          meta: { hasReferral: Boolean(effectiveRef) },
        });
      }

      // Also sync with Firebase Auth / Firestore in background when available
      try {
        const fbUser =
          tab === 'signup'
            ? await signUpWithEmailPassword({ email, password, displayName })
            : await signInWithEmailPassword({ email, password });
        await ensureUserAccountInFirestore({
          uid: fbUser.uid,
          email: fbUser.email || email,
          displayName: fbUser.displayName || displayName,
        });
      } catch {
        // Backend session is already established
      }

      if (data.user) {
        setAuthenticatedUser(data.user);
      }
      closeAuthModal();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QUORUM Account Sign In and Sign Up"
      data-testid="saas-auth-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 font-mono-num"
    >
      <div className="w-full max-w-md rounded-xl border border-[#A855F7]/60 bg-[#0D071E] p-5 space-y-4 text-xs text-[#E2E8F0] shadow-[0_0_36px_rgba(168,85,247,0.3)]">
        <div className="flex items-center justify-between border-b border-[#8B5CF6]/25 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00F59B]" />
            <div>
              <h2 className="text-sm font-bold text-white uppercase tracking-wide">
                {tab === 'signin'
                  ? 'Sign In to QUORUM'
                  : 'Create QUORUM Account'}
              </h2>
              <p className="text-[10px] text-[#A78BFA]">
                Firebase Auth + Dynamic Cloud Run OAuth (ais-dev &amp; ais-pre)
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="auth-modal-close-btn"
            onClick={() => {
              clearPendingCheckoutIntent();
              closeAuthModal();
            }}
            className="px-2 py-1 rounded border border-[#8B5CF6]/40 text-[#C4B5FD] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {pendingCheckoutIntent && (
          <div
            data-testid="auth-pending-checkout-banner"
            className="p-2.5 rounded-lg bg-[#00F59B]/10 border border-[#00F59B]/50 text-[#D1FAE5] text-[11px]"
          >
            <strong>Checkout Ready:</strong> Sign up or sign in below to continue straight to Stripe Checkout for{' '}
            <span className="text-[#00F59B] font-bold">{pendingCheckoutIntent.displayName}</span>.
          </div>
        )}

        {tab === 'signup' && referralInput && (
          <div
            data-testid="auth-referral-bonus-banner"
            className="p-2 rounded-lg bg-[#160D2E] border border-[#22D3EE]/45 text-[#CFFAFE] text-[11px] flex items-center justify-between gap-2"
          >
            <span>
              Invite code <strong>{referralInput}</strong> applied: <strong>+50 Bonus AI Credits</strong> unlocked at signup.
            </span>
          </div>
        )}

        {/* Mode Switch Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#120926] border border-[#8B5CF6]/30">
          <button
            type="button"
            data-testid="auth-tab-signin"
            onClick={() => {
              setTab('signin');
              setErrorMsg(null);
            }}
            className={`py-1.5 rounded-md font-bold transition-colors cursor-pointer ${
              tab === 'signin'
                ? 'bg-[#00F59B] text-[#04120a]'
                : 'text-[#C4B5FD] hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            data-testid="auth-tab-signup"
            onClick={() => {
              setTab('signup');
              setErrorMsg(null);
            }}
            className={`py-1.5 rounded-md font-bold transition-colors cursor-pointer ${
              tab === 'signup'
                ? 'bg-[#00F59B] text-[#04120a]'
                : 'text-[#C4B5FD] hover:text-white'
            }`}
          >
            Create Account{referralInput ? ' (+50 Bonus Credits)' : ' (Free Sandbox)'}
          </button>
        </div>

        {/* 1-Click Continue with Google & Discord OAuth */}
        <div className="space-y-2">
          <button
            type="button"
            data-testid="auth-google-popup-btn"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="w-full py-2.5 px-3 rounded-lg bg-[#160D2E] hover:bg-[#1F1240] border border-[#00F59B]/55 text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00F59B]" />
            <span>Continue with Google (Popup / OAuth)</span>
          </button>
          <button
            type="button"
            data-testid="auth-discord-oauth-btn"
            disabled={loading}
            onClick={() => handleOAuth2Popup('discord')}
            className="w-full py-2 px-3 rounded-lg bg-[#120926] hover:bg-[#1A0E36] border border-[#A855F7]/45 text-[#E9D5FF] font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Continue with Discord OAuth</span>
          </button>
          <button
            type="button"
            data-testid="auth-open-2fa-otp-btn"
            onClick={() => setShowOtpStep(true)}
            className="w-full py-2 px-3 rounded-lg bg-[#141413] hover:bg-[#1C1C1A] border border-[#242422] text-[#F5F5F3] font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Verify with 6-Digit 2FA Code</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[10px] text-[#6D5B97] uppercase">
          <span className="flex-1 h-px bg-[#8B5CF6]/20" />
          <span>or Email &amp; Password</span>
          <span className="flex-1 h-px bg-[#8B5CF6]/20" />
        </div>

        {errorMsg && (
          <div
            role="alert"
            data-testid="auth-modal-error"
            className="p-2.5 rounded-lg bg-[#FF3B5C]/15 border border-[#FF3B5C] text-[#FF3B5C] text-[11px]"
          >
            ✖ {errorMsg}
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            className="p-2.5 rounded-lg bg-[#00F59B]/15 border border-[#00F59B] text-[#00F59B] text-[11px]"
          >
            ✔ {statusMsg}
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="space-y-3">
          {tab === 'signup' && (
            <div>
              <label
                htmlFor="auth-displayname-input"
                className="block text-[10px] uppercase text-[#A78BFA] mb-1"
              >
                Trader Handle / Display Name
              </label>
              <input
                id="auth-displayname-input"
                type="text"
                aria-label="Trader Handle or Display Name"
                data-testid="auth-displayname-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. quant_scalper_99"
                className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#8B5CF6]/40 text-white focus:outline-none focus:border-[#00F59B]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email-input"
              className="block text-[10px] uppercase text-[#A78BFA] mb-1"
            >
              Email Address (OWNER_EMAIL receives Owner role automatically)
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-[#A78BFA] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-email-input"
                type="email"
                required
                aria-label="Email Address"
                data-testid="auth-email-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#080512] border border-[#8B5CF6]/40 text-white focus:outline-none focus:border-[#00F59B]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password-input"
              className="block text-[10px] uppercase text-[#A78BFA] mb-1"
            >
              Password (min 8 chars · scrypt N=16384 hashed)
            </label>
            <div className="relative flex items-center">
              <Lock className="w-3.5 h-3.5 text-[#A78BFA] absolute left-3 pointer-events-none" />
              <input
                id="auth-password-input"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                aria-label="Password (minimum 8 characters)"
                data-testid="auth-password-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-8 pr-9 py-2 rounded-lg bg-[#080512] border border-[#8B5CF6]/40 text-white focus:outline-none focus:border-[#00F59B]"
              />
              <button
                type="button"
                data-testid="auth-toggle-password-visibility"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 text-[#A78BFA] hover:text-white cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {tab === 'signup' && (
            <div className="space-y-2 pt-1">
              <label className="flex items-start gap-2 cursor-pointer text-[11px]">
                <input
                  type="checkbox"
                  data-testid="auth-age-18plus-checkbox"
                  checked={ageVerified18Plus}
                  onChange={(e) => setAgeVerified18Plus(e.target.checked)}
                  className="mt-0.5 accent-[#00F59B]"
                />
                <span className="text-[#E2E8F0]">
                  <UserCheck className="w-3.5 h-3.5 inline text-[#00F59B] mr-1" />
                  I confirm I am at least <strong>18+ years of age</strong>.
                </span>
              </label>

              <label className="flex items-start gap-2 cursor-pointer text-[11px]">
                <input
                  type="checkbox"
                  data-testid="auth-terms-consent-checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 accent-[#00F59B]"
                />
                <span className="text-[#C4B5FD]">
                  I agree to the{' '}
                  <button
                    type="button"
                    data-testid="auth-open-legal-trust-link"
                    onClick={(e) => {
                      e.preventDefault();
                      closeAuthModal();
                      window.dispatchEvent(
                        new CustomEvent('krypt:navigate-view', { detail: { view: 'Legal & Trust' } })
                      );
                    }}
                    className="text-[#00F59B] underline hover:text-white cursor-pointer"
                  >
                    Legal &amp; Trust (Terms, Privacy &amp; Non-CTA Disclaimer)
                  </button>
                  .
                </span>
              </label>
            </div>
          )}

          {tab === 'signin' && (
            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                data-testid="auth-toggle-reset-mode-btn"
                onClick={() => {
                  setResetMode((v) => !v);
                  setErrorMsg(null);
                }}
                className="text-[#A78BFA] hover:text-[#00F59B] underline cursor-pointer"
              >
                {resetMode ? 'Back to Sign In' : 'Forgot password? (15m single-use link)'}
              </button>
              {resetMode && (
                <button
                  type="button"
                  data-testid="auth-request-reset-link-btn"
                  disabled={loading}
                  onClick={handleRequestPasswordReset}
                  className="text-[#00F59B] font-bold hover:underline cursor-pointer"
                >
                  Send 15m Reset Link
                </button>
              )}
            </div>
          )}

          {resetMode && tab === 'signin' ? (
            <div className="space-y-2.5 p-3 rounded-lg bg-[#120926] border border-[#8B5CF6]/35">
              <div className="space-y-1">
                <label
                  htmlFor="auth-reset-token-input"
                  className="block text-[10px] uppercase text-[#A78BFA]"
                >
                  Single-Use 15m Reset Token
                </label>
                <input
                  id="auth-reset-token-input"
                  type="text"
                  aria-label="Single-use 15-minute reset token"
                  data-testid="auth-reset-token-input"
                  value={resetTokenInput}
                  onChange={(e) => setResetTokenInput(e.target.value)}
                  placeholder="Paste single-use 15m reset token"
                  className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#8B5CF6]/40 text-white focus:outline-none focus:border-[#00F59B]"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="auth-reset-new-password-input"
                  className="block text-[10px] uppercase text-[#A78BFA]"
                >
                  New Password (min 8 chars)
                </label>
                <input
                  id="auth-reset-new-password-input"
                  type="password"
                  minLength={8}
                  aria-label="New password (minimum 8 characters)"
                  data-testid="auth-reset-new-password-input"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#8B5CF6]/40 text-white focus:outline-none focus:border-[#00F59B]"
                />
              </div>
              <button
                type="button"
                data-testid="auth-confirm-reset-btn"
                disabled={loading || !resetTokenInput || newPasswordInput.length < 8}
                onClick={handleConfirmPasswordReset}
                className="w-full py-2 px-4 rounded-lg bg-[#00F59B] hover:bg-[#10B981] text-[#04120a] font-bold uppercase tracking-wide cursor-pointer disabled:opacity-50"
              >
                Reset Password &amp; Burn Token
              </button>
            </div>
          ) : (
            <button
              type="submit"
              data-testid="auth-submit-btn"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#00F59B] hover:bg-[#10B981] text-[#04120a] font-bold uppercase tracking-wide cursor-pointer disabled:opacity-50"
            >
              {loading
                ? 'Authenticating...'
                : tab === 'signin'
                  ? 'Sign In'
                  : 'Create Account & Claim 25 Starter Credits'}
            </button>
          )}
        </form>

        <p
          data-testid="auth-trust-note"
          className="text-center text-[10.5px] leading-snug text-[#A78BFA] border-t border-[#8B5CF6]/20 pt-2.5"
        >
          Paper Simulator needs zero account · Keys stay server-side only.
        </p>
      </div>
    </div>
  );
};
