import React from 'react';

// Legal cover for Krypt Trader (synced from v1-readonly legal-disclaimer.md).
// Footer line is visible on every view; the full 9-section disclaimer opens as a modal
// when clicking "Full disclaimer" in the footer or from the Privacy & Compliance view.

export const DISCLAIMER_ACK_KEY = 'krypt-disclaimer-ack-v1';

export const FOOTER_LINE =
  'Not financial advice. Personal tracking tool only. Trading involves substantial risk of loss. Past performance does not guarantee future results.';

export const READONLY_FOOTER_LINE =
  'READ-ONLY PUBLISHED COPY: no trade controls in this version. Not financial advice. Personal tracking tool only. Trading involves substantial risk of loss. Past performance does not guarantee future results.';

export const SURFACE_DISCLAIMERS = {
  dashboard:
    'Personal account history and simulated council metrics. Not typical results and not a forecast of future performance.',
  signals:
    'Informational model output only. Not a recommendation or trade signal to copy. Models can be wrong.',
  whaleAlert:
    'Publicly observed market activity. Not an endorsement of any side or price.',
  backtest:
    'Backtested and hypothetical figures have inherent limitations and do not represent actual trading returns.',
  agentHub:
    '"Claude Sonnet 4", "GPT-4.1", "o3-mini", "DeepSeek-R1", and similar names are display personas for local rule-based engines. No external AI service makes trade decisions.',
  screenshot:
    'Personal account snapshot for informational purposes only. Not financial advice; past performance does not guarantee future results.',
} as const;

export const DisclaimerBody: React.FC = () => (
  <div className="space-y-4 text-sm leading-relaxed text-[#A1A09A]" data-testid="legal-disclaimer-body">
    <section>
      <h3 className="text-[#F5F5F3] font-semibold mb-1">1. Not Financial Advice</h3>
      <p>
        QUORUM (&ldquo;the App&rdquo;) is a personal information and account-tracking tool
        provided for educational and operational telemetry purposes only. Nothing displayed in the App
        (including prices, model estimates, signals, strategy descriptions, agent votes, accuracy
        statistics, win rates, profit figures, backtests, or commentary) constitutes financial,
        investment, legal, or tax advice, a recommendation, or an offer or solicitation to buy,
        sell, or hold any security, derivative, or event contract.
      </p>
    </section>

    <section>
      <h3 className="text-[#F5F5F3] font-semibold mb-1">2. Risk of Loss</h3>
      <p>
        Trading involves substantial risk of loss and is not suitable for every person. Event
        contracts can expire worthless, resulting in the loss of 100% of the amount risked.
        Prices move quickly and losses can exceed expectations. Never trade with money you cannot
        afford to lose. You are solely responsible for your own trading decisions.
      </p>
    </section>

    <section>
      <h3 className="text-[#F5F5F3] font-semibold mb-1">3. Performance Figures Are Historical or Hypothetical</h3>
      <p>
        All performance information in the App (including win rate, per-agent accuracy, profit
        summaries, and backtests) reflects one personal account&rsquo;s past results or simulated
        calculations. Some figures (including synthetic or council savings amounts) are
        hypothetical: they describe trades that were considered but not executed, and no money was
        made or lost on them. Past performance does not guarantee, predict, or imply future results.
      </p>
    </section>

    <section>
      <h3 className="text-[#F5F5F3] font-semibold mb-1">4. Estimates and Data Can Be Wrong</h3>
      <p>
        Model prices, edge estimates, signals, and agent votes are algorithmic outputs and can be
        wrong, incomplete, delayed, or based on erroneous data. Market data is provided &ldquo;as
        is&rdquo; without warranty of accuracy, completeness, or timeliness.
      </p>
    </section>

    <section>
      <h3 className="text-[#F5F5F3] font-semibold mb-1">5. The &ldquo;Agents&rdquo; Are Display Labels</h3>
      <p>
        Names shown in the App (including &ldquo;Claude Sonnet 4&rdquo;, &ldquo;DeepSeek-R1&rdquo;,
        &ldquo;GPT-4.1&rdquo;, &ldquo;o3-mini&rdquo;, and
        &ldquo;Kalshi Bot&rdquo;) are display personas for local, rule-based software engines
        that vote on trade criteria. The App is not affiliated with, endorsed by, or sponsored by
        Anthropic, OpenAI, DeepSeek, or any other AI provider.
      </p>
    </section>

    <section>
      <h3 className="text-[#F5F5F3] font-semibold mb-1">6. No Affiliation With Kalshi</h3>
      <p>
        The App is an independent personal tool. It is not affiliated with, endorsed by, or
        sponsored by Kalshi Inc., KalshiEX LLC, or any exchange. &ldquo;Kalshi&rdquo; is a
        trademark of its respective owner.
      </p>
    </section>

    <section>
      <h3 className="text-[#F5F5F3] font-semibold mb-1">7. Trade Controls Act on Your Own Account Only</h3>
      <p>
        Where the App offers controls (such as pause, cancel, or order buttons), those controls
        act only on the operator&rsquo;s own connected account, at the operator&rsquo;s own
        direction and risk.
      </p>
    </section>

    <section>
      <h3 className="text-[#F5F5F3] font-semibold mb-1">8. No Warranty; Limitation</h3>
      <p>
        The App is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties
        of any kind, express or implied. To the maximum extent permitted by law, the operator
        disclaims liability for any loss or damage arising from use of, or reliance on, the App
        or its contents.
      </p>
    </section>

    <section>
      <h3 className="text-[#F5F5F3] font-semibold mb-1">9. Consult a Professional</h3>
      <p>
        If you need investment, legal, or tax guidance, consult a licensed professional in your
        jurisdiction. Do not treat anything in this App as a substitute for that advice.
      </p>
    </section>
  </div>
);

export const TermsOfServiceModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    role="dialog"
    aria-modal="true"
    aria-label="Terms of Service"
    data-testid="terms-of-service-modal"
  >
    <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-lg border border-[#242422] bg-[#141413] flex flex-col">
      <div className="px-5 py-4 border-b border-[#242422] flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#F5F5F3]">Terms of Service · QUORUM</h2>
          <p className="text-xs text-[#A1A09A] mt-0.5 font-mono-num">
            Effective Date: November 3, 2026 · Last Updated: November 3, 2026
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          data-testid="terms-of-service-close-top"
          className="px-2.5 py-1 rounded border border-[#242422] text-xs text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
        >
          Esc / Close
        </button>
      </div>
      <div className="px-5 py-4 overflow-y-auto space-y-4 text-xs leading-relaxed text-[#A1A09A]">
        <section>
          <h3 className="text-[#F5F5F3] font-semibold text-sm mb-1">1. Eligibility &amp; 18+ Requirement</h3>
          <p>
            By accessing QUORUM, you affirm that you are at least 18 years of age and legally
            permitted in your jurisdiction to view prediction-market telemetry or connect your own
            exchange API credentials.
          </p>
        </section>
        <section>
          <h3 className="text-[#F5F5F3] font-semibold text-sm mb-1">2. Self-Directed Execution &amp; Safety Guardrails</h3>
          <p>
            QUORUM defaults to Paper (Dry-Run) mode. Any live order execution requires
            explicit operator arming and valid server-side Kalshi API v2 RSA-PSS or Ed25519
            credentials. You are solely responsible for configuring and verifying your
            maxOrderDollars and dailyLossLimitDollars thresholds.
          </p>
        </section>
        <section>
          <h3 className="text-[#F5F5F3] font-semibold text-sm mb-1">3. Exchange Fee &amp; Slippage Disclosure</h3>
          <p>
            Kalshi exchange taker fees scale parabolically according to ceil(0.07 * P * (1 - P)) per
            contract. Displayed net edge figures incorporate estimated fees but cannot guarantee
            fill execution or zero market slippage.
          </p>
        </section>
        <section>
          <h3 className="text-[#F5F5F3] font-semibold text-sm mb-1">4. Operator Contact &amp; Support</h3>
          <p>
            For compliance, security disclosures, or account data requests, contact{' '}
            <a
              href="mailto:support@quorums.ai.studio"
              className="text-[#10B981] underline hover:text-[#F5F5F3]"
            >
              support@quorums.ai.studio
            </a>{' '}
            or call{' '}
            <a
              href="tel:+14158904421"
              className="text-[#10B981] underline hover:text-[#F5F5F3] font-mono-num"
            >
              +1 (415) 890-4421
            </a>
            .
          </p>
        </section>
      </div>
      <div className="px-5 py-3.5 border-t border-[#242422] flex items-center justify-between gap-3">
        <span className="text-[11px] font-mono-num text-[#6E6D68]">
          Document Version: TOS-2026.11
        </span>
        <button
          type="button"
          onClick={onClose}
          data-testid="terms-of-service-accept-btn"
          className="rounded bg-[#10B981] px-4 py-1.5 text-xs font-semibold text-[#0D0D0C] hover:bg-[#059669] cursor-pointer"
        >
          Acknowledge Terms
        </button>
      </div>
    </div>
  </div>
);

export const DisclaimerModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    role="dialog"
    aria-modal="true"
    aria-label="Disclaimer"
    data-testid="legal-disclaimer-modal"
  >
    <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-lg border border-[#242422] bg-[#141413] flex flex-col">
      <div className="px-5 py-4 border-b border-[#242422] flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#F5F5F3]">Risk Disclosure &amp; Legal Disclaimer</h2>
          <p className="text-xs text-[#A1A09A] mt-0.5">
            QUORUM is a personal tracking tool. Nothing here is financial advice.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          data-testid="legal-disclaimer-close-top"
          className="px-2.5 py-1 rounded border border-[#242422] text-xs text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
        >
          Esc / Close
        </button>
      </div>
      <div className="px-5 py-4 overflow-y-auto">
        <DisclaimerBody />
      </div>
      <div className="px-5 py-3.5 border-t border-[#242422] flex items-center justify-between gap-3">
        <span className="text-[11px] font-mono-num text-[#6E6D68]">
          Ack key: {DISCLAIMER_ACK_KEY}
        </span>
        <button
          type="button"
          onClick={onClose}
          data-testid="legal-disclaimer-ack-btn"
          className="rounded bg-[#10B981] px-5 py-2 text-xs font-semibold text-[#0D0D0C] hover:bg-[#059669] cursor-pointer"
        >
          I understand
        </button>
      </div>
    </div>
  </div>
);

export const LegalFooter: React.FC<{
  onOpenDisclaimer: () => void;
  onOpenPrivacy?: () => void;
  onOpenTerms?: () => void;
  onSelectView?: (view: string) => void;
}> = ({ onOpenDisclaimer, onOpenPrivacy, onOpenTerms, onSelectView }) => {
  const currentYear = new Date().getFullYear();
  return (
    <footer
      data-testid="legal-disclaimer-footer"
      className="shrink-0 border-t border-[#242422] bg-[#0D0D0C] px-4 py-1.5 flex flex-wrap items-center justify-between gap-3 text-[11px]"
    >
      <p className="leading-snug text-[#6E6D68] flex-1 min-w-[220px]">
        <span data-testid="footer-copyright-year" className="font-mono-num font-medium text-[#A1A09A]">
          © {currentYear} QUORUM
        </span>{' '}
        · {FOOTER_LINE}
      </p>
      <div className="flex flex-wrap items-center gap-3 shrink-0 font-mono-num">
        <a
          href="mailto:support@quorums.ai.studio"
          data-testid="legal-footer-email-link"
          className="text-[#6E6D68] hover:text-[#F5F5F3] transition-colors"
        >
          support@quorums.ai.studio
        </a>
        <a
          href="tel:+14158904421"
          data-testid="legal-footer-phone-link"
          className="text-[#6E6D68] hover:text-[#F5F5F3] transition-colors"
        >
          +1 (415) 890-4421
        </a>
        {onOpenTerms && (
          <button
            type="button"
            data-testid="legal-footer-terms-btn"
            onClick={onOpenTerms}
            className="font-medium text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
          >
            Terms of Service
          </button>
        )}
        {onOpenPrivacy && (
          <button
            type="button"
            data-testid="legal-footer-privacy-btn"
            onClick={onOpenPrivacy}
            className="font-medium text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
          >
            Privacy Policy
          </button>
        )}
        {onSelectView && (
          <button
            type="button"
            data-testid="legal-footer-guide-btn"
            onClick={() => onSelectView('Guide')}
            className="font-medium text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
          >
            FAQ &amp; Guide
          </button>
        )}
        <button
          type="button"
          data-testid="legal-disclaimer-open-btn"
          onClick={onOpenDisclaimer}
          className="font-medium text-[#A1A09A] underline decoration-dotted underline-offset-2 hover:text-[#F5F5F3] cursor-pointer"
        >
          Full disclaimer
        </button>
      </div>
    </footer>
  );
};
