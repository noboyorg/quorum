import React, { useEffect, useState } from 'react';
import { Bot, Loader2, MessageSquare, Search, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { useSaaS } from '../context/SaaSContext';
import { OUT_OF_AI_CREDITS_MESSAGE, normalizeSaaSRole } from '../simulation/saasEngine';
import { useTelemetry } from '../context/TelemetryContext';
import { kryptSecureFetch, useAsyncAction } from '../lib/botctlClient';
import { mapErrorToHumanMessage } from '../lib/errorMapper';
import { usePersistentDraft } from '../lib/usePersistentDraft';
import { emitGlobalToast } from './ToastProvider';
import { AgentThinkingBadge, ComposerLoaderBar } from './UiPrimitives';
import { formatHonestModelLabel } from '../utils/telemetryHelpers';

export interface AgentChatHistoryItem {
  id: string;
  role: 'user' | 'assistant';
  agentId: string;
  botDisplayName: string;
  text: string;
  keySource: 'dedicated' | 'universal_fallback' | 'local_rule_engine';
  activeEnvKeyName: string;
  providerName: string;
  keyMasked: string;
  balanceUsd: number;
  timestamp: string;
}

// Exact 6 Council agents everywhere across QUORUM
const COUNCIL_AGENT_ROSTER = [
  {
    id: 'THE QUANT',
    label: 'THE QUANT · Net-of-Fee EV Engine',
    roleTag: 'Post-Fee Kelly & Bayesian Edge Gate',
    accuracy: '57.7%',
    dedicatedEnv: 'DEEPSEEK_API_KEY',
    accent: '#60A5FA',
  },
  {
    id: 'PANIC',
    label: 'PANIC · Spread & Volatility Sentinel',
    roleTag: 'Spread Guard (>3¢ Veto) & Late-Window Gamma',
    accuracy: '56.9%',
    dedicatedEnv: 'ANTHROPIC_API_KEY',
    accent: '#FB7185',
  },
  {
    id: 'RISK',
    label: 'RISK · Tail-Risk & $0.50 Floor Guard',
    roleTag: 'Stop-Floor Enforcer & 15m Loss Cooldown',
    accuracy: '56.0%',
    dedicatedEnv: 'OPENAI_API_KEY',
    accent: '#FBBF24',
  },
  {
    id: 'DOUBT',
    label: 'DOUBT · Contrarian Over-Hype Auditor',
    roleTag: 'Fades Overpriced Late-Window Favorites',
    accuracy: '50.7%',
    dedicatedEnv: 'ANTHROPIC_API_KEY',
    accent: '#94A3B8',
  },
  {
    id: 'FOMO',
    label: 'FOMO · Whale & Momentum Tracker',
    roleTag: 'Tracks 100+ Contract Smart-Money Prints',
    accuracy: '48.7%',
    dedicatedEnv: 'OPENAI_API_KEY',
    accent: '#F472B6',
  },
  {
    id: 'GREED',
    label: 'GREED · Asymmetric Payout Maximizer',
    roleTag: 'Hunts High-R:R 25¢–68¢ Entry Band',
    accuracy: '47.1%',
    dedicatedEnv: 'OPENAI_API_KEY',
    accent: '#34D399',
  },
] as const;

const QUICK_PROMPTS = [
  'What is my current equity, settled W/L record, and top 15m crypto edge right now?',
  'Explain the current 6-agent Council quorum vote on KXBTC15M and KXETH15M.',
  'Check $0.50 stop-floor headroom and 25¢–68¢ entry guardrails.',
];

interface LiveAgentChatConsoleProps {
  title?: string;
  defaultAgentId?: string;
}

export const LiveAgentChatConsole: React.FC<LiveAgentChatConsoleProps> = ({
  title = 'Live 6-Agent AI Council Chat (Unified Telemetry Grounded)',
  defaultAgentId = 'THE QUANT',
}) => {
  const {
    user,
    effectiveRole,
    serverAuthenticated,
    aiCreditsRemaining,
    aiCreditsBadgeText,
    byokUnlimited,
    consumeAiCredit,
    openPricingModal,
    startStripeCheckout,
  } = useSaaS();
  const telemetry = useTelemetry();
  const [creditExhaustedNotice, setCreditExhaustedNotice] = useState<string | null>(null);
  const [forceLocalRuleEngine, setForceLocalRuleEngine] = useState<boolean>(false);

  const [selectedAgentId, setSelectedAgentId] = usePersistentDraft<string>(
    'live-chat-selected-agent-v2',
    defaultAgentId
  );
  const [botSearchQuery, setBotSearchQuery] = useState('');
  const [inputMessage, setInputMessage] = usePersistentDraft<string>(
    'live-chat-message-draft',
    'What is my current equity, settled W/L record, and top 15m crypto edge right now?'
  );

  // Ensure persisted agent ID is always one of the exact 6 Council agents
  const resolvedAgentId = COUNCIL_AGENT_ROSTER.some((a) => a.id === selectedAgentId)
    ? selectedAgentId
    : 'THE QUANT';

  const topBtc = telemetry.marketsBySeries.KXBTC15M || telemetry.markets[0];
  const topEth = telemetry.marketsBySeries.KXETH15M || telemetry.markets[1];

  const [messages, setMessages] = useState<AgentChatHistoryItem[]>([]);

  // Keep initial welcome message synced cleanly with TelemetryContext once loaded
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length > 1) return prev;
      const welcomeText = `[THE QUANT · ${telemetry.aiEngineLabel}] Account Equity: $${telemetry.equityUsd.toFixed(2)} (Cash $${telemetry.cashUsd.toFixed(2)}, Floor $${telemetry.stopFloorUsd.toFixed(2)}) · Settled Journal: ${telemetry.settledWins}W / ${telemetry.settledLosses}L (${telemetry.settledWinRatePct.toFixed(1)}%, ${telemetry.settledRealizedPnlUsd >= 0 ? '+' : '-'}$${Math.abs(telemetry.settledRealizedPnlUsd).toFixed(2)}). Top 15m books: ${topBtc?.seriesTicker || 'KXBTC15M'} YES ${topBtc?.yesBidCents ?? 50}¢/${topBtc?.yesAskCents ?? 52}¢; ${topEth?.seriesTicker || 'KXETH15M'} YES ${topEth?.yesBidCents ?? 49}¢/${topEth?.yesAskCents ?? 51}¢. 6-Agent Quorum: ${telemetry.councilSummary.yesCount} YES · ${telemetry.councilSummary.noCount} NO.`;
      return [
        {
          id: 'welcome-msg',
          role: 'assistant',
          agentId: 'THE QUANT',
          botDisplayName: 'THE QUANT',
          text: welcomeText,
          keySource: telemetry.aiKeysConfigured ? 'universal_fallback' : 'local_rule_engine',
          activeEnvKeyName: telemetry.aiKeysConfigured
            ? 'OPENROUTER_API_KEY / GEMINI_API_KEY'
            : 'LOCAL_RULE_ENGINE',
          providerName: telemetry.aiEngineLabel,
          keyMasked: telemetry.aiKeysConfigured ? 'Configured' : 'Local Rule-Based ($0.00)',
          balanceUsd: telemetry.equityUsd,
          timestamp: new Date().toLocaleTimeString(),
        },
      ];
    });
  }, [
    telemetry.aiEngineLabel,
    telemetry.aiKeysConfigured,
    telemetry.cashUsd,
    telemetry.councilSummary.noCount,
    telemetry.councilSummary.yesCount,
    telemetry.equityUsd,
    telemetry.settledLosses,
    telemetry.settledRealizedPnlUsd,
    telemetry.settledWinRatePct,
    telemetry.settledWins,
    telemetry.stopFloorUsd,
    topBtc?.seriesTicker,
    topBtc?.yesAskCents,
    topBtc?.yesBidCents,
    topEth?.seriesTicker,
    topEth?.yesAskCents,
    topEth?.yesBidCents,
  ]);

  const [routingPreview, setRoutingPreview] = useState<
    Record<
      string,
      {
        keySource: string;
        activeEnvKeyName: string;
        providerName: string;
        keyMasked: string;
        keyConfigured: boolean;
      }
    >
  >({});

  useEffect(() => {
    if (!serverAuthenticated) return;
    let mounted = true;
    kryptSecureFetch('/api/keys/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!mounted || !data?.agentRouting) return;
        const map: Record<
          string,
          {
            keySource: string;
            activeEnvKeyName: string;
            providerName: string;
            keyMasked: string;
            keyConfigured: boolean;
          }
        > = {};
        for (const item of data.agentRouting) {
          map[item.botDisplayName] = item;
        }
        setRoutingPreview(map);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      mounted = false;
    };
  }, [serverAuthenticated]);

  const creditBadgeLabel = (() => {
    if (!telemetry.aiKeysConfigured || forceLocalRuleEngine) {
      return 'Local Rule Engine ($0.00)';
    }
    const role = normalizeSaaSRole(effectiveRole);
    if (role === 'owner' || role === 'desk' || byokUnlimited || user?.byokUnlimited) {
      return role === 'owner' ? 'OWNER UNLIMITED' : 'BYOK Unlimited';
    }
    if (aiCreditsRemaining <= 0) {
      return '0 AI Credits · Local Engine';
    }
    return aiCreditsBadgeText;
  })();

  const buildLocalRuleEngineReply = (agentName: string): string =>
    `[${agentName} · Local Rule Engine ($0.00)] Equity $${telemetry.equityUsd.toFixed(2)} · Settled ${telemetry.settledWins}W / ${telemetry.settledLosses}L (${telemetry.settledWinRatePct.toFixed(1)}%, ${telemetry.settledRealizedPnlUsd >= 0 ? '+' : '-'}$${Math.abs(telemetry.settledRealizedPnlUsd).toFixed(2)}) · 6-Agent Quorum: ${telemetry.councilSummary.yesCount} YES · ${telemetry.councilSummary.noCount} NO.`;

  const { execute: handleSendMessage, isSubmitting: sending } = useAsyncAction(
    async (customPrompt?: string, forceLocalOverride = false) => {
      const promptToSend = (customPrompt ?? inputMessage).trim().slice(0, 300);
      if (!promptToSend) return;

      const usingLocalEngine =
        forceLocalOverride || forceLocalRuleEngine || !telemetry.aiKeysConfigured;

      if (!usingLocalEngine) {
        const creditCheck = await consumeAiCredit();
        if (!creditCheck.allowed) {
          setCreditExhaustedNotice(creditCheck.error || OUT_OF_AI_CREDITS_MESSAGE);
          return;
        }
      }
      setCreditExhaustedNotice(null);

      const userEntry: AgentChatHistoryItem = {
        id: `user-${Date.now()}`,
        role: 'user',
        agentId: resolvedAgentId,
        botDisplayName: resolvedAgentId,
        text: promptToSend,
        keySource: usingLocalEngine ? 'local_rule_engine' : 'universal_fallback',
        activeEnvKeyName: '',
        providerName: 'Operator',
        keyMasked: '',
        balanceUsd: telemetry.equityUsd,
        timestamp: new Date().toLocaleTimeString(),
      };

      setMessages((prev) => [...prev, userEntry]);

      if (usingLocalEngine) {
        if (!customPrompt) {
          setInputMessage('');
        }
        const localReply: AgentChatHistoryItem = {
          id: `bot-local-${Date.now()}`,
          role: 'assistant',
          agentId: resolvedAgentId,
          botDisplayName: resolvedAgentId,
          text: buildLocalRuleEngineReply(resolvedAgentId),
          keySource: 'local_rule_engine',
          activeEnvKeyName: 'LOCAL_RULE_ENGINE',
          providerName: 'Local Rule-Based Engine ($0.00)',
          keyMasked: 'Local Rule-Based ($0.00)',
          balanceUsd: telemetry.equityUsd,
          timestamp: new Date().toLocaleTimeString(),
        };
        setMessages((prev) => [...prev, localReply]);
        return;
      }

      try {
        const res = await kryptSecureFetch('/api/agent-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agentId: resolvedAgentId,
            message: promptToSend,
          }),
        });
        const data = await res.json();
        if (res.ok && data?.reply) {
          if (!customPrompt) {
            setInputMessage('');
          }
          const botReply: AgentChatHistoryItem = {
            id: `bot-${Date.now()}`,
            role: 'assistant',
            agentId: data.agentId || resolvedAgentId,
            botDisplayName: resolvedAgentId,
            text: String(data.reply),
            keySource: telemetry.aiKeysConfigured
              ? data.routing?.keySource || 'universal_fallback'
              : 'local_rule_engine',
            activeEnvKeyName: telemetry.aiKeysConfigured
              ? data.routing?.activeEnvKeyName || 'OPENROUTER_API_KEY'
              : 'LOCAL_RULE_ENGINE',
            providerName: telemetry.aiKeysConfigured
              ? data.routing?.providerName || 'Universal Fallback'
              : 'Local Rule-Based Engine ($0.00)',
            keyMasked: telemetry.aiKeysConfigured
              ? data.routing?.keyMasked || 'Configured'
              : 'Local Rule-Based ($0.00)',
            balanceUsd: telemetry.equityUsd,
            timestamp: new Date().toLocaleTimeString(),
          };
          setMessages((prev) => [...prev, botReply]);
        } else if (!res.ok) {
          const mapped = mapErrorToHumanMessage({
            status: res.status,
            message: data?.error || `HTTP ${res.status}`,
          });
          emitGlobalToast({
            kind: mapped.severity === 'warning' ? 'warning' : 'error',
            title: mapped.title,
            message: mapped.message,
            code: mapped.code,
          });
        }
      } catch {
        if (!customPrompt) {
          setInputMessage('');
        }
        const fallbackReply: AgentChatHistoryItem = {
          id: `bot-fallback-${Date.now()}`,
          role: 'assistant',
          agentId: resolvedAgentId,
          botDisplayName: resolvedAgentId,
          text: `[${resolvedAgentId} · ${telemetry.aiEngineLabel}] Equity $${telemetry.equityUsd.toFixed(2)} · Settled ${telemetry.settledWins}W / ${telemetry.settledLosses}L (${telemetry.settledWinRatePct.toFixed(1)}%, ${telemetry.settledRealizedPnlUsd >= 0 ? '+' : '-'}$${Math.abs(telemetry.settledRealizedPnlUsd).toFixed(2)}) · 6-Agent Quorum: ${telemetry.councilSummary.yesCount} YES · ${telemetry.councilSummary.noCount} NO.`,
          keySource: 'local_rule_engine',
          activeEnvKeyName: 'LOCAL_RULE_ENGINE',
          providerName: 'Local Rule-Based Engine ($0.00)',
          keyMasked: 'Local Rule-Based ($0.00)',
          balanceUsd: telemetry.equityUsd,
          timestamp: new Date().toLocaleTimeString(),
        };
        setMessages((prev) => [...prev, fallbackReply]);
      }
    }
  );

  const activeBotMeta =
    COUNCIL_AGENT_ROSTER.find((b) => b.id === resolvedAgentId) ?? COUNCIL_AGENT_ROSTER[0];
  const activeBotRouting = routingPreview[resolvedAgentId];
  const filteredBots = COUNCIL_AGENT_ROSTER.filter((b) => {
    const q = botSearchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      b.id.toLowerCase().includes(q) ||
      b.roleTag.toLowerCase().includes(q) ||
      b.dedicatedEnv.toLowerCase().includes(q)
    );
  });

  return (
    <div
      data-testid="live-agent-chat-console"
      className="rounded-2xl p-5 bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] space-y-4"
    >
      {/* Top Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle,#242422)]">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#10B981]" />
          <div className="text-xs font-bold tracking-tight text-[var(--text-primary,#F5F5F3)]">
            {title}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono-num tabular-nums text-[11px]">
          <button
            type="button"
            data-testid="agent-chat-ai-credits-badge"
            onClick={() => openPricingModal()}
            className="px-2.5 py-1 rounded-lg bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)] text-[#10B981] font-semibold hover:border-[#10B981]/50 cursor-pointer"
          >
            ⚡ {creditBadgeLabel}
          </button>
          <span
            data-testid="agent-chat-live-balance-pill"
            className="px-2.5 py-1 rounded-lg bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)] text-[#10B981] font-semibold"
          >
            Equity: ${telemetry.equityUsd.toFixed(2)} · {telemetry.settledWins}W / {telemetry.settledLosses}L ·{' '}
            {telemetry.settledRealizedPnlUsd >= 0 ? '+$' : '-$'}
            {Math.abs(telemetry.settledRealizedPnlUsd).toFixed(2)}
          </span>
        </div>
      </div>

      {/* 3-Column Bento Chat Layout */}
      <div
        data-testid="live-chat-three-column-grid"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
      >
        {/* Left Column (3 Cols): Exact 6 Council Agents Roster */}
        <div
          data-testid="live-chat-left-roster"
          className="lg:col-span-3 rounded-2xl p-3.5 bg-[var(--bg-canvas,#0D0D0C)] border border-[var(--border-subtle,#242422)] flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <span
              data-testid="council-roster-count-header"
              className="text-xs font-semibold text-[var(--text-primary,#F5F5F3)]"
            >
              AI Council Agents ({filteredBots.length})
            </span>
            <span className="text-[10px] font-mono-num text-[#10B981]">
              {COUNCIL_AGENT_ROSTER.length} Ready
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary,#A1A09A)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Filter AI Council Agents"
              data-testid="live-chat-bot-search-input"
              value={botSearchQuery}
              onChange={(e) => setBotSearchQuery(e.target.value)}
              placeholder="Search 6 agents..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] text-xs text-[var(--text-primary,#F5F5F3)] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div className="space-y-1.5 flex-1 overflow-y-auto">
            {(filteredBots.length > 0 ? filteredBots : COUNCIL_AGENT_ROSTER).map((bot) => {
              const isSelected = resolvedAgentId === bot.id;
              const agentVote =
                telemetry.councilSummary.agents.find((a) => a.id === bot.id)?.vote ?? 'NO';
              return (
                <button
                  key={bot.id}
                  type="button"
                  data-testid={`select-chat-agent-${bot.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                  onClick={() => setSelectedAgentId(bot.id)}
                  className={`w-full p-2.5 rounded-xl text-left transition-all cursor-pointer flex items-start gap-2.5 border ${
                    isSelected
                      ? 'bg-[#10B981]/15 border-[#10B981] text-[var(--text-primary,#F5F5F3)]'
                      : 'bg-[var(--bg-card,#141413)] border-[var(--border-subtle,#242422)] text-[var(--text-secondary,#A1A09A)] hover:border-[#10B981]/40'
                  }`}
                >
                  <div className="w-8 h-8 rounded-xl bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)] flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" style={{ color: bot.accent }} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[var(--text-primary,#F5F5F3)] truncate">
                        {bot.id}
                      </span>
                      <span className="font-mono-num tabular-nums text-[10px] text-[#10B981] shrink-0">
                        {bot.accuracy}
                      </span>
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary,#A1A09A)] truncate mt-0.5">
                      {bot.roleTag}
                    </div>
                    <div className="flex items-center justify-between text-[10px] leading-tight font-mono-num text-[var(--text-muted,#8E8D86)] mt-1">
                      <span>{telemetry.aiKeysConfigured ? bot.dedicatedEnv : 'Local Rules ($0.00)'}</span>
                      <span className={agentVote === 'YES' ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                        {agentVote}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center Column (6 Cols): Active Conversation Thread & Input Bar */}
        <div
          data-testid="live-chat-center-thread"
          className="lg:col-span-6 rounded-2xl p-4 bg-[var(--bg-canvas,#0D0D0C)] border border-[var(--border-subtle,#242422)] flex flex-col justify-between gap-3"
        >
          {/* Thread Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle,#242422)]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 flex items-center justify-center">
                <Bot className="w-4 h-4 text-[#10B981]" />
              </div>
              <div>
                <div className="text-xs font-bold text-[var(--text-primary,#F5F5F3)]">
                  {activeBotMeta.id}
                </div>
                <div className="text-[10px] text-[var(--text-secondary,#A1A09A)]">
                  {activeBotMeta.roleTag} · {telemetry.aiEngineLabel}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <AgentThinkingBadge
                agentName={activeBotMeta.id}
                isThinking={sending}
                label={
                  sending
                    ? `${activeBotMeta.id} evaluating`
                    : telemetry.aiKeysConfigured
                      ? `${activeBotMeta.id} ready`
                      : 'Local Rule Engine'
                }
              />
              <span className="font-mono-num tabular-nums text-[10px] text-[#10B981]">
                Acc {activeBotMeta.accuracy}
              </span>
            </div>
          </div>

          {/* Quick Prompts */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q, idx) => (
              <button
                key={q}
                type="button"
                data-testid={`agent-chat-quick-prompt-${idx}`}
                onClick={() => {
                  setInputMessage(q);
                  void handleSendMessage(q);
                }}
                className="px-2.5 py-1 rounded-lg bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] hover:border-[#10B981]/60 text-[11px] font-mono-num text-[var(--text-secondary,#A1A09A)] hover:text-[var(--text-primary,#F5F5F3)] cursor-pointer transition-colors text-left"
              >
                ⚡ {q}
              </button>
            ))}
          </div>

          {/* Chat Messages Feed */}
          <div
            data-testid="agent-chat-messages-feed"
            className="h-64 overflow-y-auto space-y-2.5 p-3 rounded-xl bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] font-mono-num text-xs"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                data-testid={`agent-chat-msg-${m.role}`}
                className={`p-3 rounded-2xl border ${
                  m.role === 'user'
                    ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[var(--text-primary,#F5F5F3)] ml-6'
                    : 'bg-[var(--bg-elevated,#1C1C1A)] border-[var(--border-subtle,#242422)] text-[var(--text-primary,#F5F5F3)] mr-4'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--text-secondary,#A1A09A)] mb-1">
                  <span className="font-bold text-[#10B981]">
                    {m.role === 'user'
                      ? `YOU → ${formatHonestModelLabel(m.botDisplayName, true)}`
                      : `🤖 ${formatHonestModelLabel(m.botDisplayName, true)}`}
                  </span>
                  <div className="flex items-center gap-2 tabular-nums">
                    {m.role === 'assistant' && (
                      <span className="text-[var(--text-muted,#8E8D86)]">
                        {m.providerName}
                      </span>
                    )}
                    <span>{m.timestamp}</span>
                  </div>
                </div>
                <div className="leading-relaxed whitespace-pre-wrap">{m.text}</div>
              </div>
            ))}
          </div>

          {/* Out of AI Credits Inline Banner */}
          {creditExhaustedNotice && (
            <div
              role="alert"
              data-testid="agent-chat-out-of-credits-banner"
              className="p-2.5 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[#F59E0B]"
            >
              <span className="font-semibold">{creditExhaustedNotice}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="agent-chat-add-250-credits-btn"
                  onClick={() => void startStripeCheckout('credits_250')}
                  className="px-2.5 py-1 rounded bg-[#10B981] text-[#04120a] font-bold text-[10px] hover:bg-[#059669] cursor-pointer"
                >
                  Add 250 Credits ($9)
                </button>
                <button
                  type="button"
                  data-testid="agent-chat-switch-local-engine-btn"
                  onClick={() => {
                    setForceLocalRuleEngine(true);
                    setCreditExhaustedNotice(null);
                    void handleSendMessage(undefined, true);
                  }}
                  className="px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] font-semibold text-[10px] hover:border-[#10B981] cursor-pointer"
                >
                  Switch to Free Local Engine
                </button>
              </div>
            </div>
          )}

          {/* Composer Loader + Chat Input Bar */}
          <div className="space-y-1">
            <ComposerLoaderBar active={sending} />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={300}
                aria-label="Message AI Agent"
                data-testid="agent-chat-input"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value.slice(0, 300))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                placeholder={`Ask ${resolvedAgentId} about equity, 15m crypto markets, or Council quorum...`}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] font-mono-num text-base md:text-xs text-[var(--text-primary,#F5F5F3)] focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                data-testid="agent-chat-send-btn"
                disabled={sending}
                onClick={() => void handleSendMessage()}
                className="px-4 py-2.5 rounded-xl font-mono-num text-xs font-semibold bg-[#10B981] text-[#04120a] hover:bg-[#059669] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {sending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{sending ? 'Sending...' : `Ask ${resolvedAgentId}`}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column (3 Cols): Active Agent Profile & Unified Telemetry Context Card */}
        <div
          data-testid="live-chat-right-profile"
          className="lg:col-span-3 rounded-2xl p-4 bg-[var(--bg-canvas,#0D0D0C)] border border-[var(--border-subtle,#242422)] flex flex-col justify-between gap-3"
        >
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-[#10B981]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--text-primary,#F5F5F3)] truncate">
                  {activeBotMeta.id}
                </div>
                <div className="text-[11px] text-[var(--text-secondary,#A1A09A)] truncate">
                  {activeBotMeta.roleTag}
                </div>
              </div>
            </div>

            <div
              data-testid="agent-chat-routing-badge"
              className="p-2.5 rounded-xl bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] font-mono-num text-[11px] text-[var(--text-secondary,#A1A09A)]"
            >
              {!telemetry.aiKeysConfigured
                ? '⚙️ Local Rule-Based Engine ($0.00) · No external AI API keys configured'
                : activeBotRouting?.keySource === 'dedicated' ||
                    activeBotRouting?.keySource === 'dedicated-override'
                  ? `🔑 Dedicated Key (${activeBotRouting.activeEnvKeyName}: ${activeBotRouting.keyMasked})`
                  : `🌐 Universal AI Routing (${activeBotRouting?.activeEnvKeyName || 'OPENROUTER_API_KEY / GEMINI_API_KEY'})`}
            </div>

            {/* Unified Settled Journal Card */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#10B981]/15 via-[var(--bg-card,#141413)] to-[var(--bg-card,#141413)] border border-[#10B981]/40 space-y-2 font-mono-num tabular-nums">
              <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary,#A1A09A)]">
                <span>SETTLED JOURNAL P&amp;L</span>
                <span className="text-[#10B981] font-bold">
                  {telemetry.kalshiVerified ? 'VERIFIED' : 'SNAPSHOT'}
                </span>
              </div>
              <div className="text-xl font-bold text-[var(--text-primary,#F5F5F3)]">
                {telemetry.settledRealizedPnlUsd >= 0 ? '+$' : '-$'}
                {Math.abs(telemetry.settledRealizedPnlUsd).toFixed(2)}
              </div>
              <div className="text-[11px] text-[var(--text-secondary,#A1A09A)]">
                {telemetry.settledWinRatePct.toFixed(1)}% Win Rate · {telemetry.settledWins}W /{' '}
                {telemetry.settledLosses}L
              </div>
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle,#242422)] font-mono-num tabular-nums text-[11px]">
            <div className="flex items-center justify-between text-[var(--text-secondary,#A1A09A)]">
              <span>Stop Floor Guard</span>
              <strong className="text-[#10B981] inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>${telemetry.stopFloorUsd.toFixed(2)} Locked</span>
              </strong>
            </div>
            <div className="flex items-center justify-between text-[var(--text-secondary,#A1A09A)]">
              <span>15m Crypto Series</span>
              <strong className="text-[var(--text-primary,#F5F5F3)]">
                BTC · ETH · SOL · DOGE · XRP
              </strong>
            </div>
            <div className="flex items-center justify-between text-[var(--text-secondary,#A1A09A)]">
              <span>6-Agent Quorum</span>
              <strong data-testid="live-chat-council-quorum" className="text-[#10B981]">
                {telemetry.councilSummary.yesCount} YES · {telemetry.councilSummary.noCount} NO
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
