import React, { useState } from 'react';
import { Eye, EyeOff, MessageSquare, Send, Trophy } from 'lucide-react';
import { LiveAgentChatConsole } from '../LiveAgentChatConsole';
import { useSaaS } from '../../context/SaaSContext';
import { useTelemetry } from '../../context/TelemetryContext';

const LEADERBOARD = [
  { rank: 1, trader: 'negri_runs_v14', streak: '14W', winRate: '68.4%', netPnl: '+$1,819.21' },
  { rank: 2, trader: 'quant_moggy_99', streak: '11W', winRate: '65.9%', netPnl: '+$1,240.50' },
  { rank: 3, trader: 'kalshi_whale_spy', streak: '9W', winRate: '64.2%', netPnl: '+$982.15' },
  { rank: 4, trader: 'sol_15m_scalper', streak: '7W', winRate: '61.3%', netPnl: '+$614.80' },
];

export const DiscordView: React.FC = () => {
  const { testDiscordWebhook, permissions, openPricingModal } = useSaaS();
  const telemetry = useTelemetry();
  const [channelName, setChannelName] = useState('#quorum-live-fills');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [showWebhookUrl, setShowWebhookUrl] = useState(false);
  const [alerts, setAlerts] = useState({
    whalePrints100Plus: true,
    councilApprovedSignals: true,
    tradeFillsAndSettlements: true,
  });
  const [embedSent, setEmbedSent] = useState<string | null>(null);
  const [sendingWebhook, setSendingWebhook] = useState(false);

  const handleSendTestAlert = async () => {
    if (!permissions.canConfigureDiscordWebhooks) {
      openPricingModal(
        'Unlock Council Pro ($29/mo) or Autopilot ($79/mo) to configure custom Discord Webhook alerts.'
      );
      return;
    }
    setSendingWebhook(true);
    try {
      const res = await testDiscordWebhook({
        webhookUrl,
        alertType: 'whale_print',
        alerts,
      });
      setEmbedSent(
        res.message || `Dispatched rich trade embed to Discord channel ${channelName}`
      );
    } finally {
      setSendingWebhook(false);
    }
  };

  return (
    <section
      aria-label="QUORUM Discord Community Hub and Webhook Broadcaster"
      data-testid="discord-view"
      className="h-full w-full overflow-y-auto p-4 md:p-6 space-y-4 bg-[var(--bg-canvas,#0D0D0C)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle,#242422)]">
        <div className="flex items-center gap-2.5">
          <MessageSquare className="w-5 h-5 text-[#10B981]" />
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-primary,#F5F5F3)] tracking-tight">
              Live Chat &amp; Discord · QUORUM Syndicate Hub
            </h1>
            <p className="text-xs text-[var(--text-secondary,#A1A09A)]">
              3-Column AI Bot Live Chat (with real Kalshi balance &amp; 15m crypto context), webhook trade broadcaster, and win-streak leaderboard.
            </p>
          </div>
        </div>

        <span className="font-mono-num tabular-nums text-xs text-[#10B981] font-medium">
          6 Council Agents Ready · {telemetry.aiEngineLabel}
        </span>
      </div>

      {/* 3-Column Live AI Bot Chat Console wired to /api/agent-chat */}
      <LiveAgentChatConsole title="LIVE CHAT — 6-AGENT AI COUNCIL (THE QUANT · PANIC · RISK · DOUBT · FOMO · GREED)" />

      {embedSent && (
        <div
          data-testid="discord-webhook-status-banner"
          className="px-3.5 py-2 rounded-xl bg-[#10B981]/15 border border-[#10B981]/50 text-xs font-mono-num text-[#10B981]"
        >
          ✔ {embedSent}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Webhook Trade Broadcaster Card (6 cols) */}
        <div className="rounded-2xl p-5 bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] lg:col-span-6 space-y-3.5">
          <div className="text-xs font-bold tracking-tight text-[var(--text-primary,#F5F5F3)]">
            Discord Webhook Trade Broadcaster
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs text-[var(--text-secondary,#A1A09A)] block mb-1">
                Target Syndicate Channel
              </label>
              <input
                type="text"
                aria-label="Target Syndicate Channel"
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas,#0D0D0C)] border border-[var(--border-subtle,#242422)] font-mono-num text-xs text-[var(--text-primary,#F5F5F3)]"
              />
            </div>

            <div>
              <label className="text-xs text-[var(--text-secondary,#A1A09A)] block mb-1">
                Discord Webhook URL
              </label>
              <div className="relative flex items-center">
                <input
                  type={showWebhookUrl ? 'text' : 'password'}
                  autoComplete="off"
                  aria-label="Discord Webhook URL"
                  data-testid="discord-webhook-url-input"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://discord.com/api/webhooks/••••"
                  className="w-full pl-3 pr-9 py-2 rounded-xl bg-[var(--bg-canvas,#0D0D0C)] border border-[var(--border-subtle,#242422)] font-mono-num text-xs text-[var(--text-primary,#F5F5F3)]"
                />
                <button
                  type="button"
                  data-testid="discord-webhook-visibility-toggle"
                  aria-label={showWebhookUrl ? 'Hide Discord Webhook URL' : 'Show Discord Webhook URL'}
                  aria-pressed={showWebhookUrl}
                  onClick={() => setShowWebhookUrl((v) => !v)}
                  className="absolute right-2 p-1 rounded text-[var(--text-secondary,#A1A09A)] hover:text-[var(--text-primary,#F5F5F3)] cursor-pointer"
                >
                  {showWebhookUrl ? (
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* 3 Alert Event Checkboxes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono-num text-xs">
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)] cursor-pointer">
              <input
                type="checkbox"
                data-testid="discord-alert-whale-checkbox"
                checked={alerts.whalePrints100Plus}
                onChange={(e) =>
                  setAlerts((p) => ({ ...p, whalePrints100Plus: e.target.checked }))
                }
                className="accent-[#10B981]"
              />
              <span className="text-[var(--text-primary,#F5F5F3)]">Whale prints ($100+)</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)] cursor-pointer">
              <input
                type="checkbox"
                data-testid="discord-alert-council-checkbox"
                checked={alerts.councilApprovedSignals}
                onChange={(e) =>
                  setAlerts((p) => ({ ...p, councilApprovedSignals: e.target.checked }))
                }
                className="accent-[#10B981]"
              />
              <span className="text-[var(--text-primary,#F5F5F3)]">Council APPROVED signals</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)] cursor-pointer">
              <input
                type="checkbox"
                data-testid="discord-alert-fills-checkbox"
                checked={alerts.tradeFillsAndSettlements}
                onChange={(e) =>
                  setAlerts((p) => ({
                    ...p,
                    tradeFillsAndSettlements: e.target.checked,
                  }))
                }
                className="accent-[#10B981]"
              />
              <span className="text-[var(--text-primary,#F5F5F3)]">Trade fills &amp; settlements</span>
            </label>
          </div>

          {/* Rich Embed Preview */}
          <div className="p-3.5 rounded-xl bg-[var(--bg-canvas,#0D0D0C)] border border-[var(--border-subtle,#242422)] space-y-1.5 font-mono-num tabular-nums text-xs">
            <div className="text-[10px] text-[var(--text-secondary,#A1A09A)]">
              QUORUM BOT · {channelName} · Today at 14:20 ET
            </div>
            <div className="font-bold text-[var(--text-primary,#F5F5F3)]">
              ⚡ SIGNAL PREVIEW: {telemetry.markets[0]?.seriesTicker || 'KXBTC15M'} YES @ {telemetry.markets[0]?.yesAskCents ?? 50}¢
            </div>
            <div className="text-[#10B981]">
              Model Fair: {(telemetry.markets[0]?.fairValueCents ?? 54).toFixed(1)}¢ · Edge: +{(telemetry.markets[0]?.edgeCents ?? 4.0).toFixed(1)}¢ · Council Quorum: {telemetry.councilSummary.yesCount} YES - {telemetry.councilSummary.noCount} NO
            </div>
          </div>

          <button
            type="button"
            data-testid="send-discord-embed-btn"
            disabled={sendingWebhook}
            onClick={handleSendTestAlert}
            className="w-full py-2.5 px-4 rounded-xl font-mono-num text-xs font-bold bg-[#10B981] text-[#04120a] hover:bg-[#059669] flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sendingWebhook ? 'Sending Test Alert...' : 'Send Test Alert'}</span>
          </button>
        </div>

        {/* Community Win-Streak Leaderboard (6 cols) */}
        <div className="rounded-2xl p-5 bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] lg:col-span-6 space-y-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#10B981]" />
            <strong className="text-xs font-bold tracking-tight text-[var(--text-primary,#F5F5F3)]">
              Community Win-Streak Leaderboard
            </strong>
          </div>

          <div className="space-y-2">
            {LEADERBOARD.map((row) => (
              <div
                key={row.rank}
                className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)] font-mono-num tabular-nums text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] text-[var(--text-primary,#F5F5F3)] font-bold flex items-center justify-center">
                    #{row.rank}
                  </span>
                  <div>
                    <strong className="text-[var(--text-primary,#F5F5F3)] block">{row.trader}</strong>
                    <span className="text-[10px] text-[var(--text-secondary,#A1A09A)]">
                      Win Rate {row.winRate}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[#10B981] font-bold">{row.netPnl}</div>
                  <div className="text-[10px] text-[var(--text-secondary,#A1A09A)]">{row.streak} streak</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
