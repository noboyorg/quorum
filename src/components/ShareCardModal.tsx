import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, ExternalLink, Share, X } from 'lucide-react';
import { drawShareCardCanvas, type ShareCardPayload } from '../utils/shareCardCanvas';
import {
  buildTradeReceiptShareCopy,
  buildXShareIntentUrl,
  trackGrowthEvent,
} from '../utils/growthFunnel';
import { emitGlobalToast } from './ToastProvider';

export interface ShareCardModalProps {
  open: boolean;
  onClose: () => void;
  payload: ShareCardPayload | null;
}

export const ShareCardModal: React.FC<ShareCardModalProps> = ({ open, onClose, payload }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  const shareText = useMemo(() => {
    if (!payload) return '';
    return buildTradeReceiptShareCopy({
      ticker: payload.ticker,
      side: payload.side,
      priceCents: payload.priceCents,
      outcomeLabel: payload.outcomeLabel,
      pnlUsd: payload.pnlUsd,
      edgeCents: payload.edgeCents,
      modeLabel: payload.modeLabel,
      kalshiPromoCode: payload.kalshiPromoCode,
      referralUrl: payload.referralUrl,
    });
  }, [payload]);

  useEffect(() => {
    if (!open || !payload || !canvasRef.current) return;
    drawShareCardCanvas(canvasRef.current, payload);
    void trackGrowthEvent('share_card', {
      meta: { ticker: payload.ticker, mode: payload.modeLabel },
    });
  }, [open, payload]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !payload) return null;

  const isLightMode =
    typeof document !== 'undefined' &&
    (document.documentElement.dataset.theme === 'light' ||
      document.documentElement.classList.contains('light'));

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    const safeTicker = (payload.ticker || 'quorum').replace(/[^A-Za-z0-9_-]/g, '_');
    a.download = `quorum-card-${safeTicker}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    emitGlobalToast({
      kind: 'success',
      title: 'Share Card Exported',
      message: `Saved PNG card for ${payload.ticker} with invite link ${payload.referralUrl}.`,
    });
  };

  const handleCopyShareCopy = () => {
    const fullText = `${shareText} ${payload.referralUrl}`;
    try {
      void navigator.clipboard?.writeText(fullText);
    } catch {
      // ignore
    }
    setCopiedText(true);
    window.setTimeout(() => setCopiedText(false), 2200);
    emitGlobalToast({
      kind: 'success',
      title: 'Copied Post & Invite URL',
      message: 'Paste directly into Discord, X, or Telegram.',
    });
  };

  const xIntentHref = buildXShareIntentUrl(shareText, payload.referralUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share QUORUM Card"
      data-testid="share-card-modal"
      onClick={onClose}
      className="fixed inset-0 z-[155] flex items-center justify-center bg-black/75 p-3 md:p-6 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl rounded-2xl border p-4 md:p-5 space-y-4 font-mono-num text-xs ${
          isLightMode
            ? 'bg-white text-zinc-900 border-zinc-200 shadow-2xl'
            : 'bg-[#141413] text-[#F5F5F3] border-[#242422] shadow-2xl'
        }`}
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <Share className="w-4 h-4 text-[#10B981]" />
            <div>
              <h2 className="text-sm font-bold">Share Proof-of-Council Receipt</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Includes your personal invite link (+50 / +100 AI Credits) &amp; {payload.modeLabel} badge
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="share-card-close-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl overflow-hidden border border-[#242422] bg-[#0D0D0C]">
          <canvas
            ref={canvasRef}
            data-testid="share-card-canvas"
            className="w-full h-auto block aspect-[16/9]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            data-testid="share-card-download-btn"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10B981] text-[#04120a] font-bold hover:bg-[#059669] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PNG</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="share-card-copy-text-btn"
              onClick={handleCopyShareCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold hover:border-[#10B981] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-[#10B981]" />
              <span>{copiedText ? 'Copied Post ✓' : 'Copy Post + Invite'}</span>
            </button>

            <a
              href={xIntentHref}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="share-card-post-x-link"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0D0D0C] border border-[#242422] text-[#F5F5F3] font-semibold hover:border-[#10B981]"
            >
              <span>Post on X</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
