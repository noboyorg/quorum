import React, { useState } from 'react';
import { Globe, Search, ExternalLink, Sparkles, Loader2, ArrowUpRight, X } from 'lucide-react';
import { useSaaS } from '../context/SaaSContext';
import { kryptSecureFetch, useAsyncAction } from '../lib/botctlClient';
import { mapErrorToHumanMessage } from '../lib/errorMapper';
import { usePersistentDraft } from '../lib/usePersistentDraft';
import { emitGlobalToast } from './ToastProvider';

export interface GroundedMarketResult {
  query: string;
  analysis: string;
  sources: { uri: string; title: string }[];
  searchQueries: string[];
  timestamp: string;
}

interface MarketSearchGroundingPanelProps {
  initialQuery?: string;
  compact?: boolean;
  onClose?: () => void;
  onInjectGroundedSignal?: (query: string, summarySnippet: string) => void;
}

const PRESET_QUERIES = [
  'Will Bitcoin be above $100,000 on Dec 31?',
  'Fed interest rate cut odds at next FOMC meeting',
  'Solana price catalysts and network activity today',
  'US recession probability and latest CPI inflation data',
];

export const MarketSearchGroundingPanel: React.FC<MarketSearchGroundingPanelProps> = ({
  initialQuery = '',
  compact = false,
  onClose,
  onInjectGroundedSignal,
}) => {
  const { consumeAiCredit } = useSaaS();
  const [query, setQuery] = usePersistentDraft<string>(
    'market-search-grounding-query',
    initialQuery || PRESET_QUERIES[0]
  );
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GroundedMarketResult | null>(null);
  const [injectedBanner, setInjectedBanner] = useState(false);

  const { execute: runSearchGrounding, isSubmitting: loading } = useAsyncAction(
    async (targetQuery: string) => {
      const trimmed = targetQuery.trim();
      if (!trimmed) return;

      const creditCheck = await consumeAiCredit();
      if (!creditCheck.allowed) return;

      setQuery(trimmed);
      setError(null);
      setInjectedBanner(false);

      try {
        const response = await kryptSecureFetch('/api/ground-market', {
          method: 'POST',
          body: JSON.stringify({ query: trimmed }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || `Request failed with status ${response.status}`);
        }

        setResult(data as GroundedMarketResult);
      } catch (err: unknown) {
        const mapped = mapErrorToHumanMessage(err);
        setError(mapped.message);
        emitGlobalToast({
          kind: mapped.severity === 'warning' ? 'warning' : 'error',
          title: mapped.title,
          message: mapped.message,
          code: mapped.code,
        });
      }
    }
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearchGrounding(query);
  };

  const handleInject = () => {
    if (!result || !onInjectGroundedSignal) return;
    const firstLine =
      result.analysis
        .split('\n')
        .map((l) => l.replace(/^[#*\-\d.\s]+/, '').trim())
        .find((l) => l.length > 15) || result.query;
    onInjectGroundedSignal(result.query, firstLine.slice(0, 72));
    setInjectedBanner(true);
  };

  return (
    <div className="krypt-card p-4 border border-[#242422] bg-[#141413] text-[#F5F5F3]">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#1C1C1A] border border-[#242422] text-[#10B981]">
            <Globe className="w-3.5 h-3.5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <strong className="text-xs font-semibold text-[#F5F5F3]">
                Live Google Search Grounding
              </strong>
              <span className="text-[10px] font-mono-num px-2 py-0.5 rounded bg-[#0D0D0C] text-[#A1A09A] border border-[#242422]">
                gemini-2.5-flash · googleSearch
              </span>
            </div>
            <p className="text-[11px] text-[#A1A09A] mt-0.5">
              Ground any prediction market, crypto asset, or macro signal with live web facts and verified citations.
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Search Grounding Panel"
            className="p-1 rounded-lg bg-[#0D0D0C] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Search Form */}
      <form onSubmit={handleSubmit} className="mt-3 flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#A1A09A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask or ground a prediction market (e.g., Will Bitcoin top $100K? Fed rate decision?)"
            className="w-full pl-8 pr-3 py-2 rounded-lg text-base md:text-xs bg-[#0D0D0C] border border-[#242422] text-[#F5F5F3] placeholder-[#6E6D68] focus:outline-none focus:border-[#10B981]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#10B981] text-[#0D0D0C] hover:bg-[#059669] disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Searching Google…</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ground with Google Search</span>
            </>
          )}
        </button>
      </form>

      {/* Preset Quick Chips */}
      <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
        <span className="text-[10px] uppercase tracking-wide text-[#6D5B97] font-mono-num mr-1">
          LIVE PRESETS:
        </span>
        {PRESET_QUERIES.map((preset) => (
          <button
            key={preset}
            type="button"
            disabled={loading}
            onClick={() => runSearchGrounding(preset)}
            className="text-[10px] font-mono-num px-2 py-1 rounded-md bg-[#160D2E] border border-[#8B5CF6]/25 text-[#C084FC] hover:border-[#22D3EE] hover:text-white transition-colors cursor-pointer truncate max-w-[230px]"
          >
            {preset}
          </button>
        ))}
      </div>

      {/* Error State */}
      {error && (
        <div className="mt-3 p-3 rounded-lg bg-[#FF3B5C]/10 border border-[#FF3B5C]/40 text-xs text-[#FF3B5C]">
          <strong className="font-semibold">Search Grounding Error:</strong> {error}
        </div>
      )}

      {/* Grounded Result Display */}
      {result && (
        <div
          className={`mt-3 pt-3 border-t border-[#8B5CF6]/25 space-y-3 ${
            compact ? 'max-h-[300px] overflow-y-auto pr-1' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs font-bold text-[#00F59B] font-mono-num flex items-center gap-1.5">
              <span>● GROUNDED MARKET BRIEFING:</span>
              <span className="text-white">“{result.query}”</span>
            </div>

            {onInjectGroundedSignal && (
              <button
                type="button"
                onClick={handleInject}
                className="px-2.5 py-1 rounded-md text-[11px] font-mono-num font-semibold bg-[#00F59B]/15 border border-[#00F59B]/50 text-[#00F59B] hover:bg-[#00F59B]/25 flex items-center gap-1 cursor-pointer"
              >
                <span>{injectedBanner ? '✔ Injected into 3D Hub' : '⚡ Send to 3D Council & Ticker'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="p-3 rounded-lg bg-[#090514]/90 border border-[#8B5CF6]/25 text-xs text-[#E2E8F0] whitespace-pre-wrap leading-relaxed font-mono-num">
            {result.analysis}
          </div>

          {/* Search Queries Used */}
          {result.searchQueries && result.searchQueries.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] uppercase tracking-wide text-[#6D5B97] font-mono-num">
                GOOGLE QUERIES:
              </span>
              {result.searchQueries.map((sq) => (
                <span
                  key={sq}
                  className="text-[10px] font-mono-num px-2 py-0.5 rounded bg-[#160D2E] border border-[#8B5CF6]/20 text-[#A78BFA]"
                >
                  🔍 {sq}
                </span>
              ))}
            </div>
          )}

          {/* Grounding Chunks / Verified Web Sources */}
          <div>
            <div className="text-[10px] uppercase tracking-wide text-[#22D3EE] font-mono-num font-semibold mb-1.5">
              VERIFIED GOOGLE SEARCH SOURCES ({result.sources.length}):
            </div>
            {result.sources.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {result.sources.map((src, i) => (
                  <a
                    key={`${src.uri}-${i}`}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#160D2E]/90 border border-[#22D3EE]/30 hover:border-[#22D3EE] text-[11px] text-[#E2E8F0] hover:text-white transition-colors group"
                  >
                    <span className="truncate font-medium">{src.title}</span>
                    <ExternalLink className="w-3 h-3 text-[#22D3EE] shrink-0 opacity-75 group-hover:opacity-100" />
                  </a>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-[#6D5B97] font-mono-num">
                Grounded via Google Search knowledge index.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
