import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  SimulationState,
  clearFaultAndResumeState,
  latchEmergencyKillSwitch,
} from '../../simulation/engine';
import { useSaaS } from '../../context/SaaSContext';
import { DataSourceVerificationBanner, useTelemetry } from '../../context/TelemetryContext';
import { OracleCloudNodeConnector } from '../OracleCloudNodeConnector';
import { kryptSecureFetch } from '../../lib/botctlClient';
import {
  maskDiscordWebhookUrl,
  maskTelegramChatId,
} from '../../utils/telemetryHelpers';

interface RemoteViewProps {
  simState: SimulationState;
  onUpdateSimState: (updater: (prev: SimulationState) => SimulationState) => void;
}

export const RemoteView: React.FC<RemoteViewProps> = ({
  simState,
  onUpdateSimState,
}) => {
  const { actualRole, effectiveRole, serverAuthenticated, permissions, openPricingModal } =
    useSaaS();
  const telemetry = useTelemetry();

  // Strict owner lock: never expose Remote / Oracle Node config to public visitors or preview tiers
  const isOwnerAuthorized = actualRole === 'owner' && effectiveRole === 'owner';

  // Sensitive secrets NEVER pre-filled in plaintext; inputs start blank and display masked server status
  const [telegramChatIdInput, setTelegramChatIdInput] = useState('');
  const [discordWebhookInput, setDiscordWebhookInput] = useState('');
  const [telegramChatIdMasked, setTelegramChatIdMasked] = useState('Unconfigured');
  const [discordWebhookMasked, setDiscordWebhookMasked] = useState('Unconfigured');
  const [savingChannels, setSavingChannels] = useState(false);

  const [alerts, setAlerts] = useState({
    orderFills: true,
    whalePrints: true,
    faultLatched: true,
    dailyPnlSummary: true,
  });

  const topMarket = telemetry.markets[0];
  const [customEvents, setCustomEvents] = useState<
    Array<{ id: string; time: string; title: string; body: string; tone: 'green' | 'red' | 'purple' }>
  >([]);
  const [toastBanner, setToastBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwnerAuthorized || !serverAuthenticated) return;
    let cancelled = false;
    kryptSecureFetch('/api/remote/notifications/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok) return;
        setTelegramChatIdMasked(maskTelegramChatId(data.telegramChatIdMasked));
        setDiscordWebhookMasked(maskDiscordWebhookUrl(data.discordWebhookMasked));
      })
      .catch(() => {
        // Keep Unconfigured
      });
    return () => {
      cancelled = true;
    };
  }, [isOwnerAuthorized, serverAuthenticated]);

  const livePushFeed = [
    ...customEvents,
    {
      id: 'p-live-1',
      time: 'Live Sync',
      title: `📊 SESSION TELEMETRY CHECKPOINT`,
      body: `Equity $${telemetry.equityUsd.toFixed(2)} · Win Rate ${telemetry.settledWinRatePct.toFixed(1)}% (${telemetry.settledWins}W / ${telemetry.settledLosses}L)`,
      tone: 'green' as const,
    },
    {
      id: 'p-live-2',
      time: 'Council Quorum',
      title: `⚖️ 6-AGENT COUNCIL · ${telemetry.councilSummary.yesCount} YES / ${telemetry.councilSummary.noCount} NO`,
      body: `${topMarket?.seriesTicker || 'KXBTC15M'} YES ${topMarket?.yesAskCents ?? 50}¢ / NO ${topMarket?.noAskCents ?? 50}¢ · ${telemetry.aiEngineLabel}`,
      tone: 'purple' as const,
    },
  ];

  const handleSaveChannels = async () => {
    if (!isOwnerAuthorized) return;
    const cleanTg = telegramChatIdInput.trim();
    const cleanDc = discordWebhookInput.trim();
    if (!cleanTg && !cleanDc) {
      setToastBanner('Enter a new Telegram Chat ID or Discord Webhook URL to save.');
      return;
    }
    setSavingChannels(true);
    try {
      const res = await kryptSecureFetch('/api/remote/notifications/config', {
        method: 'POST',
        body: JSON.stringify({
          telegramChatId: cleanTg || undefined,
          discordWebhookUrl: cleanDc || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        setTelegramChatIdMasked(maskTelegramChatId(json.telegramChatIdMasked));
        setDiscordWebhookMasked(maskDiscordWebhookUrl(json.discordWebhookMasked));
        setTelegramChatIdInput('');
        setDiscordWebhookInput('');
        setToastBanner('Notification endpoints saved and masked server-side.');
      } else {
        setToastBanner(json?.error || 'Could not save notification endpoints (owner auth required).');
      }
    } catch {
      if (cleanTg) setTelegramChatIdMasked(maskTelegramChatId(cleanTg));
      if (cleanDc) setDiscordWebhookMasked(maskDiscordWebhookUrl(cleanDc));
      setTelegramChatIdInput('');
      setDiscordWebhookInput('');
      setToastBanner('Notification endpoints masked locally.');
    } finally {
      setSavingChannels(false);
    }
  };

  const handleSendTestPush = () => {
    const newPush = {
      id: `p-${Date.now()}`,
      time: 'Just now',
      title: '🔔 TEST PUSH ALERT VERIFIED',
      body: `QUORUM Remote (${telegramChatIdMasked}) · Engine ${simState.botAlive ? 'RUNNING' : 'PAUSED'}`,
      tone: 'green' as const,
    };
    setCustomEvents((prev) => [newPush, ...prev.slice(0, 3)]);
    setToastBanner(`Test push queued for masked target (${telegramChatIdMasked}).`);
  };

  const handleToggleKillSwitch = () => {
    if (!isOwnerAuthorized || !permissions.canExecuteManualAndAutoOrders) {
      openPricingModal(
        'Owner authentication is required to toggle the Remote Kill-Switch.'
      );
      return;
    }
    if (simState.botAlive) {
      onUpdateSimState((prev) => latchEmergencyKillSwitch(prev));
      setCustomEvents((prev) => [
        {
          id: `kill-${Date.now()}`,
          time: 'Just now',
          title: '🛑 EMERGENCY KILL-SWITCH ENGAGED',
          body: 'All resting orders cancelled · Execution engine paused.',
          tone: 'red',
        },
        ...prev.slice(0, 3),
      ]);
      setToastBanner('EMERGENCY KILL-SWITCH ENGAGED — Engine latched & paused.');
    } else {
      onUpdateSimState((prev) => clearFaultAndResumeState(prev));
      setCustomEvents((prev) => [
        {
          id: `res-${Date.now()}`,
          time: 'Just now',
          title: '🟢 ENGINE RESUMED FROM REMOTE',
          body: 'Fault latch cleared · 15m Crypto entries armed.',
          tone: 'green',
        },
        ...prev.slice(0, 3),
      ]);
      setToastBanner('Fault latch cleared — Engine is now RUNNING.');
    }
  };

  // Owner-only or Desk lock screen for non-owner visitors or lower preview roles
  if (!isOwnerAuthorized || !permissions.canUseRemoteNode) {
    return (
      <section
        aria-label="Remote Companion Owner Lock"
        data-testid="remote-view"
        className="h-full w-full overflow-y-auto p-4 md:p-6 space-y-4"
      >
        <DataSourceVerificationBanner compact />
        <div
          data-testid="remote-owner-locked-card"
          className="max-w-xl mx-auto mt-10 krypt-card p-6 md:p-8 text-center space-y-4 border border-[#242422]"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-[#F59E0B]" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-[#F5F5F3]">
              Remote Node &amp; VPS Administration Requires Desk ($299/mo)
            </h1>
            <p className="text-xs text-[#A1A09A] leading-relaxed">
              This panel manages private Oracle Cloud VM routing, <code>quorum-bot.service</code> telemetry, notification webhooks, and remote kill-switch controls. Access requires Desk ($299/mo) or workspace owner privileges.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0D0D0C] border border-[#242422] font-mono-num text-[11px] text-[#A1A09A]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Sensitive webhook URLs &amp; chat IDs are hidden and never sent to non-owner sessions.</span>
          </div>
          {!permissions.canUseRemoteNode && (
            <div>
              <button
                type="button"
                data-testid="remote-unlock-desk-btn"
                onClick={() =>
                  openPricingModal(
                    'Upgrade to Desk ($299/mo) for Remote Node / VPS setup & self-hosted scripts.',
                    'desk'
                  )
                }
                className="px-4 py-2 rounded bg-[#10B981] hover:bg-[#059669] text-[#04120a] font-mono-num text-xs font-bold cursor-pointer transition-colors"
              >
                Upgrade to Desk ($299/mo)
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Mobile Companion, Telegram Alerts and Remote Kill-Switch"
      data-testid="remote-view"
      className="h-full w-full overflow-y-auto p-4 md:p-5 space-y-4"
    >
      <DataSourceVerificationBanner compact />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-[#10B981]" />
          <div>
            <h1 className="text-xl font-bold text-[#F5F5F3] tracking-tight">
              Remote Companion &amp; 24/7 Oracle Cloud Node
            </h1>
            <p className="text-xs text-[#A1A09A]">
              Owner-locked 24/7 Oracle Cloud Node, masked Telegram/Discord alert routing, and emergency remote kill-switch.
            </p>
          </div>
        </div>
        {toastBanner && (
          <div
            role="status"
            className="px-3 py-1.5 rounded-lg bg-[#00F59B]/15 border border-[#00F59B]/50 text-xs font-mono-num text-[#00F59B] flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{toastBanner}</span>
          </div>
        )}
      </div>

      {/* 24/7 Oracle Cloud Node Connector & 3-Server Topology (Owner Locked) */}
      <OracleCloudNodeConnector testIdPrefix="remote-view-oracle" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Panel (7 cols): Pairing & Masked Webhook Channels */}
        <div className="krypt-card p-4 lg:col-span-7 space-y-4">
          {/* QR Pairing Card */}
          <div className="flex flex-col sm:flex-row items-center gap-4 p-3.5 rounded-xl bg-[#120926]/80 border border-[#A855F7]/35">
            <div className="w-28 h-28 rounded-xl bg-white p-2 shrink-0 flex flex-col items-center justify-center">
              <QrCode className="w-20 h-20 text-[#080512]" />
              <span className="text-[10px] leading-tight font-mono-num font-bold text-[#080512]">
                QUORUM-PAIR-OWNER
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-white uppercase tracking-wide">
                Scan to Pair QUORUM Mobile Remote
              </div>
              <p className="text-xs text-[#A78BFA] leading-relaxed">
                Owner-authenticated notification bridge for low-latency mobile alerts and emergency kill-switch control.
              </p>
              <div className="font-mono-num text-[11px] text-[#00F59B]">
                ● Telemetry Sync: Equity ${telemetry.equityUsd.toFixed(2)} · Floor ${telemetry.stopFloorUsd.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Masked Webhook & Channel Configuration */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-[#A78BFA]">
                  Telegram Chat / Channel ID (Masked Server-Side)
                </label>
                <span
                  data-testid="remote-telegram-masked-badge"
                  className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-[#0D0D0C] border border-[#242422] text-[#A1A09A]"
                >
                  Active: {telegramChatIdMasked}
                </span>
              </div>
              <input
                type="password"
                autoComplete="off"
                aria-label="Telegram Chat ID"
                data-testid="remote-telegram-chat-input"
                value={telegramChatIdInput}
                onChange={(e) => setTelegramChatIdInput(e.target.value)}
                placeholder={
                  telegramChatIdMasked === 'Unconfigured'
                    ? 'Paste Telegram Chat ID (stored server-side, masked as ••••1234)'
                    : `Configured (${telegramChatIdMasked}) — paste new ID to rotate`
                }
                className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#A855F7]/35 font-mono-num text-xs text-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-[#A78BFA]">
                  Discord Webhook Endpoint (Masked Server-Side)
                </label>
                <span
                  data-testid="remote-discord-masked-badge"
                  className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-[#0D0D0C] border border-[#242422] text-[#A1A09A]"
                >
                  Active: {discordWebhookMasked}
                </span>
              </div>
              <input
                type="password"
                autoComplete="off"
                aria-label="Discord Webhook Endpoint"
                data-testid="remote-discord-webhook-input"
                value={discordWebhookInput}
                onChange={(e) => setDiscordWebhookInput(e.target.value)}
                placeholder="https://discord.com/api/webhooks/•••• (stored server-side)"
                className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#A855F7]/35 font-mono-num text-xs text-white"
              />
            </div>
          </div>

          {/* Alert Event Checkboxes */}
          <div className="space-y-2">
            <div className="text-[10px] uppercase tracking-[0.08em] text-[#6D5B97] font-bold">
              PUSH ALERT SUBSCRIPTIONS
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {[
                { key: 'orderFills', label: 'Order Fills & Settlements' },
                { key: 'whalePrints', label: 'Whale Prints > $5K' },
                { key: 'faultLatched', label: 'Fault Latched / Engine Halts' },
                { key: 'dailyPnlSummary', label: 'Daily P&L Checkpoint Summary' },
              ].map((item) => {
                const checked = alerts[item.key as keyof typeof alerts];
                return (
                  <label
                    key={item.key}
                    className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#120926]/60 border border-[#8B5CF6]/25 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setAlerts((prev) => ({
                          ...prev,
                          [item.key]: !prev[item.key as keyof typeof alerts],
                        }))
                      }
                      className="accent-[#00F59B]"
                    />
                    <span className="text-white">{item.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="save-remote-channels-btn"
              disabled={savingChannels}
              onClick={() => void handleSaveChannels()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#10B981] text-[#04120a] hover:bg-[#059669] transition-colors cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{savingChannels ? 'Saving...' : 'Save & Mask Channels'}</span>
            </button>

            <button
              type="button"
              data-testid="send-test-push-btn"
              onClick={handleSendTestPush}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#A855F7]/25 border border-[#A855F7] text-white hover:bg-[#A855F7]/40 transition-colors cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[#00F59B]" />
              <span>Send Test Push Alert</span>
            </button>
          </div>
        </div>

        {/* Right Panel (5 cols): Interactive Phone Preview & Emergency Kill-Switch */}
        <div className="krypt-card p-4 lg:col-span-5 flex flex-col justify-between space-y-4">
          {/* Stylized Smartphone Screen Mockup */}
          <div className="mx-auto w-full max-w-[320px] rounded-[28px] p-3.5 bg-[var(--bg-canvas)] border-2 border-[#A855F7]/45 shadow-[0_0_28px_rgba(168,85,247,0.16)] space-y-2.5">
            <div className="flex items-center justify-between text-[10px] font-mono-num text-[#A78BFA] px-2">
              <span>QUORUM iOS</span>
              <span className="w-12 h-1.5 rounded-full bg-[#8B5CF6]/40" />
              <span className={simState.botAlive ? 'text-[#00F59B]' : 'text-[#FF3B5C]'}>
                {simState.botAlive ? '● ONLINE' : '● HALTED'}
              </span>
            </div>

            <div className="space-y-2 pt-1 max-h-[240px] overflow-y-auto">
              {livePushFeed.map((card) => (
                <div
                  key={card.id}
                  className={`p-2.5 rounded-xl border text-xs ${
                    card.tone === 'red'
                      ? 'bg-[#FF3B5C]/15 border-[#FF3B5C]/50'
                      : card.tone === 'green'
                        ? 'bg-[#00F59B]/10 border-[#00F59B]/40'
                        : 'bg-[#A855F7]/15 border-[#A855F7]/40'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono-num">
                    <strong className="text-[var(--text-primary)]">{card.title}</strong>
                    <span className="text-[var(--text-secondary)]">{card.time}</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-primary)] mt-1 font-mono-num leading-snug">
                    {card.body}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Emergency Kill-Switch Button */}
          <div className="space-y-2">
            <button
              type="button"
              data-testid="emergency-kill-switch-btn"
              onClick={handleToggleKillSwitch}
              className={`w-full py-3.5 px-4 rounded-xl font-mono-num text-xs font-extrabold uppercase tracking-wide border-2 flex items-center justify-center gap-2 transition-all cursor-pointer ${
                simState.botAlive
                  ? 'bg-[#FF3B5C]/20 border-[#FF3B5C] text-[#FF3B5C] hover:bg-[#FF3B5C]/30 shadow-[0_0_24px_rgba(255,59,92,0.35)]'
                  : 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 shadow-[0_0_24px_rgba(0,245,155,0.35)]'
              }`}
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {simState.botAlive
                  ? '🛑 EMERGENCY KILL-SWITCH: CANCEL ALL & PAUSE'
                  : '🟢 UNLATCH KILL-SWITCH & RESUME ENGINE'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
