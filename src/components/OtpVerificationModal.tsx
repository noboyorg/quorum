import React, { useState, useRef, useEffect } from 'react';

export interface OtpVerificationModalProps {
  destination?: string;
  expectedCode?: string;
  showDemoAutofillPill?: boolean;
  onVerified: () => void;
  onResend?: () => void;
  onClose?: () => void;
}

export type OtpStatus = 'idle' | 'checking' | 'error' | 'verified';

export const OtpVerificationModal: React.FC<OtpVerificationModalProps> = ({
  destination = '+1 (415) 555-0132',
  expectedCode = '482913',
  showDemoAutofillPill = true,
  onVerified,
  onResend,
  onClose,
}) => {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [status, setStatus] = useState<OtpStatus>('idle');
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const verifyCode = (code: string) => {
    setStatus('checking');
    setTimeout(() => {
      if (code === expectedCode) {
        setStatus('verified');
        setTimeout(() => onVerified(), 1100);
      } else {
        setStatus('error');
        setTimeout(() => {
          setDigits(['', '', '', '', '', '']);
          setStatus('idle');
          setActiveIndex(0);
          inputRefs.current[0]?.focus();
        }, 900);
      }
    }, 450);
  };

  const handleDigitChange = (index: number, rawValue: string) => {
    if (status === 'checking' || status === 'verified') return;

    const clean = rawValue.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    // Handle multi-digit paste or 1-tap SMS autofill
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setDigits(next);
      const nextFocus = Math.min(chars.length, 5);
      setActiveIndex(nextFocus);
      inputRefs.current[nextFocus]?.focus();

      if (chars.length === 6) {
        verifyCode(chars.join(''));
      }
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);

    if (index < 5) {
      setActiveIndex(index + 1);
      inputRefs.current[index + 1]?.focus();
    }

    const combined = next.join('');
    if (combined.length === 6 && !next.includes('')) {
      verifyCode(combined);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (status === 'checking' || status === 'verified') return;
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const chars = pasted.split('');
    const next = ['', '', '', '', '', ''];
    chars.forEach((ch, idx) => {
      next[idx] = ch;
    });
    setDigits(next);
    const nextFocus = Math.min(chars.length, 5);
    setActiveIndex(nextFocus);
    inputRefs.current[nextFocus]?.focus();
    if (chars.length === 6) {
      verifyCode(chars.join(''));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      setActiveIndex(index - 1);
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'Escape' && onClose) {
      onClose();
    }
  };

  const triggerOneTapAutofill = () => {
    if (status === 'checking' || status === 'verified') return;
    const chars = expectedCode.split('');
    chars.forEach((ch, idx) => {
      setTimeout(() => {
        setDigits((prev) => {
          const copy = [...prev];
          copy[idx] = ch;
          return copy;
        });
        setActiveIndex(idx);
        if (idx === 5) {
          verifyCode(expectedCode);
        }
      }, idx * 45);
    });
  };

  return (
    <div
      data-testid="otp-verification-card"
      data-otp-status={status}
      className="relative w-full max-w-[420px] mx-auto rounded-2xl bg-[#FAF9F6] text-[#141413] p-8 shadow-xl overflow-hidden border border-[#E5E4DF] select-none"
    >
      {/* Subtle iridescent corner aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-16 w-44 h-44 rounded-full opacity-55 blur-xl"
        style={{
          background: 'conic-gradient(from 180deg, #60a5fa, #34d399, #fbbf24, #f472b6, #60a5fa)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-16 w-44 h-44 rounded-full opacity-55 blur-xl"
        style={{
          background: 'conic-gradient(from 0deg, #34d399, #60a5fa, #f472b6, #fbbf24, #34d399)',
        }}
      />

      {onClose && (
        <button
          type="button"
          data-testid="otp-modal-close-btn"
          aria-label="Close verification dialog"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 z-20 px-2 py-0.5 rounded text-xs text-[#6E6D68] hover:text-[#141413] cursor-pointer"
        >
          ✕
        </button>
      )}

      <div className="relative z-10 flex flex-col items-center text-center">
        <h2 className="text-lg font-semibold tracking-tight text-[#141413]">Enter the code</h2>
        <p data-testid="otp-destination-subtitle" className="text-xs text-[#6E6D68] mt-1 font-mono-num">
          Sent to {destination}
        </p>

        {/* Morph between 6-Tile Input Row and Verified Checkmark */}
        <div className="min-h-[96px] flex flex-col items-center justify-center w-full mt-5">
          {status === 'verified' ? (
            <div
              data-testid="otp-verified-state"
              className="flex flex-col items-center animate-[fadeIn_220ms_ease-out]"
            >
              <svg
                className="w-10 h-10 text-[#141413]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span className="text-xs text-[#6E6D68] mt-2 font-medium">Verified</span>
            </div>
          ) : (
            <>
              <div
                data-testid="otp-digit-row"
                className={`flex items-center justify-center gap-2 transition-transform ${
                  status === 'error' ? 'animate-[shake_320ms_ease-in-out]' : ''
                }`}
              >
                {digits.map((digit, idx) => {
                  const isFilled = digit !== '';
                  const isFocused = activeIndex === idx && status === 'idle';
                  const isError = status === 'error';

                  return (
                    <input
                      key={`otp-slot-${idx}`}
                      ref={(el) => {
                        inputRefs.current[idx] = el;
                      }}
                      data-testid={`otp-digit-input-${idx}`}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={6}
                      disabled={status === 'checking'}
                      value={digit}
                      onFocus={() => setActiveIndex(idx)}
                      onPaste={handlePaste}
                      onChange={(e) => handleDigitChange(idx, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(idx, e)}
                      aria-label={`Digit ${idx + 1}`}
                      className={`w-11 h-13 rounded-xl text-center text-lg font-semibold font-mono-num transition-all duration-150 outline-none ${
                        isError
                          ? 'bg-[#FFF1F2] text-[#EF4444] border border-[#EF4444] scale-95'
                          : isFilled
                          ? 'bg-white text-[#141413] shadow-sm border border-[#E5E4DF] scale-100 animate-[otpPop_160ms_cubic-bezier(0.16,1,0.3,1)]'
                          : isFocused
                          ? 'bg-white text-[#141413] border-[1.5px] border-[#141413] shadow-sm'
                          : 'bg-[#EFECE6] text-[#141413] border border-transparent'
                      }`}
                    />
                  );
                })}
              </div>

              {/* Concise Status Feedback */}
              <div className="h-5 mt-3 flex items-center justify-center text-xs">
                {status === 'checking' && (
                  <span data-testid="otp-status-checking" className="text-[#6E6D68]">
                    Checking...
                  </span>
                )}
                {status === 'error' && (
                  <span data-testid="otp-status-error" className="text-[#EF4444] font-medium">
                    Wrong code
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* 1-Tap "From Messages" Autofill Pill or Resend Link */}
        {status !== 'verified' && (
          <div className="mt-2 flex flex-col items-center gap-2">
            {showDemoAutofillPill && (
              <button
                type="button"
                data-testid="otp-one-tap-autofill-pill"
                onClick={triggerOneTapAutofill}
                className="px-3.5 py-1.5 rounded-full bg-white border border-[#E5E4DF] shadow-sm text-xs text-[#6E6D68] hover:border-[#141413] transition-colors cursor-pointer"
              >
                From Messages •{' '}
                <strong className="text-[#141413] font-mono-num">
                  {expectedCode.slice(0, 3)} {expectedCode.slice(3)}
                </strong>
              </button>
            )}

            {onResend && (
              <button
                type="button"
                data-testid="otp-resend-code-btn"
                onClick={onResend}
                className="text-[11px] text-[#6E6D68] hover:text-[#141413] underline cursor-pointer"
              >
                Resend code
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
