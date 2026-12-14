import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Database,
  Eye,
  EyeOff,
  Globe,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import {
  buildOracleThreeServerTopologySnapshot,
  ORACLE_24_7_SETUP_SCRIPT,
  ORACLE_REMOTE_PROXIED_ROUTES,
  ORACLE_REMOTE_PROXY_TIMEOUT_MS,
  OracleThreeServerTopologySnapshot,
} from '../simulation/engine';
import { useSaaS } from '../context/SaaSContext';
import { useTelemetry } from '../context/TelemetryContext';
import { emitGlobalToast } from './ToastProvider';
import { kryptSecureFetch, useAsyncAction } from '../lib/botctlClient';
import { usePersistentDraft } from '../lib/usePersistentDraft';
import { db } from '../firebase/firebaseClient';

export interface OracleCloudNodeConnectorProps {
  compact?: boolean;
  testIdPrefix?: string;
}

export const OracleCloudNodeConnector: React.FC<OracleCloudNodeConnectorProps> = ({
  compact = false,
  testIdPrefix = 'oracle-connector',
}) => {
  const { actualRole, effectiveRole, serverAuthenticated } = useSaaS();
  const telemetry = useTelemetry();
  const isOwner = actualRole === 'owner' && effectiveRole === 'owner';

  const [draft, setDraft] = usePersistentDraft<{
    remoteBotNodeUrl: string;
    botctlApiToken: string;
    regionLabel: string;
  }>('oracle_remote_node_draft_v1', {
    remoteBotNodeUrl: '',
    botctlApiToken: '',
    regionLabel: 'US East (Ashburn) · us-ashburn-1',
  });

  const [tokenMasked, setTokenMasked] = useState<string>('Unconfigured');
  const [showToken, setShowToken] = useState<boolean>(false);
  const [customStatusLabel, setCustomStatusLabel] = useState<string | null>(null);
  const statusLabel =
    customStatusLabel ||
    `LOCAL SNAPSHOT ENGINE ACTIVE ($${telemetry.equityUsd.toFixed(2)} Equity · $${telemetry.stopFloorUsd.toFixed(2)} Floor · 2s Proxy Ready)`;
  const [scriptCopied, setScriptCopied] = useState<boolean>(false);
  const [showScriptPreview, setShowScriptPreview] = useState<boolean>(false);
  const [topology, setTopology] = useState<OracleThreeServerTopologySnapshot>(() =>
    buildOracleThreeServerTopologySnapshot({
      remoteBotNodeUrl: draft.remoteBotNodeUrl,
      regionLabel: draft.regionLabel,
    })
  );

  useEffect(() => {
    if (!serverAuthenticated || !isOwner) return;
    let cancelled = false;
    kryptSecureFetch('/api/oracle-node/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (typeof data.botctlApiTokenMasked === 'string' && data.botctlApiTokenMasked) {
          setTokenMasked(data.botctlApiTokenMasked);
        }
        if (typeof data.remoteBotNodeUrl === 'string' && data.remoteBotNodeUrl && !draft.remoteBotNodeUrl) {
          setDraft((prev) => ({
            ...prev,
            remoteBotNodeUrl: data.remoteBotNodeUrl,
            regionLabel: data.regionLabel || prev.regionLabel,
          }));
        }
        if (data.topology) {
          setTopology(data.topology);
        }
      })
      .catch(() => {
        // Fallback to local topology snapshot
      });
    return () => {
      cancelled = true;
    };
  }, [serverAuthenticated, isOwner]);

  const { execute: handleSaveConfig, isSubmitting: isSaving } = useAsyncAction(async () => {
    const res = await kryptSecureFetch('/api/oracle-node/config', {
      method: 'POST',
      body: JSON.stringify({
        remoteBotNodeUrl: draft.remoteBotNodeUrl.trim(),
        botctlApiToken: draft.botctlApiToken.trim() || undefined,
        regionLabel: draft.regionLabel,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      emitGlobalToast({
        kind: 'error',
        title: 'Invalid Oracle Node URL',
        message:
          json.error ||
          'REMOTE_BOT_NODE_URL must start with https:// or http:// (or leave blank for local snapshot mode).',
      });
      return;
    }

    if (typeof json.botctlApiTokenMasked === 'string') {
      setTokenMasked(json.botctlApiTokenMasked);
    }
    if (json.topology) {
      setTopology(json.topology);
    }

    // Best-effort sync to Firestore bot_config/remote_node when authenticated as owner
    try {
      if (db && isOwner) {
        await setDoc(doc(db, 'bot_config', 'remote_node'), {
          remoteBotNodeUrl: json.remoteBotNodeUrl || '',
          botctlApiTokenMasked: json.botctlApiTokenMasked || tokenMasked,
          regionLabel: draft.regionLabel,
          updated_at: new Date().toISOString(),
        });
      }
    } catch {
      // Server-side .env.local + remote_node.json already saved
    }

    setCustomStatusLabel(
      json.remoteBotNodeUrl
        ? `PROXIED TO 24/7 ORACLE VM (${json.remoteBotNodeUrl} · 2000ms Timeout Guard)`
        : null
    );
    emitGlobalToast({
      kind: 'success',
      title: '24/7 Oracle Node Saved',
      message: json.remoteBotNodeUrl
        ? `Saved remote node endpoint to encrypted server-side configuration.`
        : 'Cleared remote node URL — serving local JSON snapshots.',
    });
  });

  const { execute: handlePingNode, isSubmitting: isPinging } = useAsyncAction(async () => {
    const startedAt = performance.now();
    try {
      const res = await kryptSecureFetch('/api/oracle-node/test', {
        method: 'POST',
        body: JSON.stringify({
          remoteBotNodeUrl: draft.remoteBotNodeUrl.trim(),
          regionLabel: draft.regionLabel,
        }),
      });
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
      const json = await res.json().catch(() => ({}));
      if (json.topology) {
        setTopology(json.topology);
      }
      if (!res.ok) {
        const errMsg =
          json.error || `HTTP ${res.status} — Owner authentication or configured node URL required.`;
        setCustomStatusLabel(`PING FAILED (HTTP ${res.status} · ${elapsedMs}ms) — Fallback Local Snapshot`);
        emitGlobalToast({
          kind: 'warning',
          title: `Node Ping HTTP ${res.status} (${elapsedMs}ms)`,
          message: errMsg,
          durationMs: 4200,
        });
        return;
      }
      const modeText =
        typeof json.modeLabel === 'string'
          ? `${json.modeLabel} (HTTP ${res.status} · ${elapsedMs}ms)`
          : `HTTP ${res.status} · ${elapsedMs}ms · Verified 2s proxy timeout & local fallback.`;
      setCustomStatusLabel(modeText);
      emitGlobalToast({
        kind: json.reachable ? 'success' : 'info',
        title: json.reachable
          ? `Oracle 24/7 Node Online (${elapsedMs}ms)`
          : `2s Fallback Guard Verified (${elapsedMs}ms)`,
        message: modeText,
        durationMs: 4000,
      });
    } catch (err) {
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
      const reason = err instanceof Error ? err.message : 'Network timeout';
      setCustomStatusLabel(`PING ERROR (${elapsedMs}ms) — ${reason}`);
      emitGlobalToast({
        kind: 'error',
        title: `Node Ping Error (${elapsedMs}ms)`,
        message: reason,
        durationMs: 4200,
      });
    }
  });

  const handleCopySetupScript = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(ORACLE_24_7_SETUP_SCRIPT);
      }
    } catch {
      // ignore clipboard errors in headless browser
    }
    setScriptCopied(true);
    window.setTimeout(() => setScriptCopied(false), 3000);
    emitGlobalToast({
      kind: 'success',
      title: 'Copied setup-oracle-24-7.sh',
      message: 'Paste into your Ubuntu 24.04 SSH session to provision Node 22, Python venv, PM2 & systemd.',
    });
  };

  if (!isOwner) {
    return (
      <div
        data-testid={`${testIdPrefix}-owner-locked`}
        className="krypt-card p-5 flex items-center gap-3 font-mono-num text-xs text-[#A1A09A] border border-[#242422]"
      >
        <Lock className="w-4 h-4 text-[#F59E0B] shrink-0" />
        <span>
          24/7 Oracle Cloud Node configuration is restricted to the workspace owner (<code>role === &apos;owner&apos;</code>).
        </span>
      </div>
    );
  }

  return (
    <div
      data-testid={`${testIdPrefix}-root`}
      className="space-y-4 font-mono-num text-xs"
    >
      {/* Card 1: Remote Bot Node URL & Token Configuration (Solid .krypt-card per Rule 2) */}
      <div
        data-testid={`${testIdPrefix}-config-card`}
        className="krypt-card p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#242422]">
          <div>
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#10B981]" />
              <h2 className="text-sm font-semibold text-[#F5F5F3]">
                24/7 Oracle Cloud Always Free Node Connector ($0.00/mo)
              </h2>
            </div>
            <p className="text-[11px] text-[#A1A09A] mt-0.5">
              Connects Cloud Run UI to your 24/7 Oracle Ampere A1 + 2 Micro VMs with a{' '}
              <strong>{ORACLE_REMOTE_PROXY_TIMEOUT_MS}ms timeout</strong> and automatic local JSON snapshot fallback.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="copy-oracle-setup-script-btn"
              onClick={() => void handleCopySetupScript()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#10B981] hover:bg-[#059669] text-[#04120a] font-bold text-xs cursor-pointer transition-colors"
            >
              {scriptCopied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied setup-oracle-24-7.sh ✓</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy 24/7 Oracle Setup Script (setup-oracle-24-7.sh)</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="toggle-oracle-setup-script-preview-btn"
              onClick={() => setShowScriptPreview((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#1C1C1A] border border-[#242422] text-[#F5F5F3] hover:border-[#10B981] text-xs cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5 text-[#10B981]" />
              <span>{showScriptPreview ? 'Hide Script' : 'View Script'}</span>
            </button>
          </div>
        </div>

        {/* Collapsible 1-Command Setup Script Preview */}
        {showScriptPreview && (
          <div
            data-testid="oracle-setup-script-preview"
            className="p-3.5 rounded-md bg-[#0D0D0C] border border-[#242422] space-y-2"
          >
            <div className="flex items-center justify-between text-[11px] text-[#A1A09A]">
              <span>
                1-Command Ubuntu 24.04 Provisioner (<code>setup-oracle-24-7.sh</code>) — Node.js 22, Python venv, PM2, Caddy HTTPS &amp; systemd <code>krypt-floor-guard.timer</code>
              </span>
              <a
                href="/setup-oracle-24-7.sh"
                download="setup-oracle-24-7.sh"
                className="text-[#10B981] hover:underline font-semibold"
              >
                Download .sh
              </a>
            </div>
            <pre className="p-3 rounded bg-[#141413] border border-[#242422] text-[10.5px] text-[#E2E8F0] overflow-x-auto max-h-56 leading-relaxed">
              {ORACLE_24_7_SETUP_SCRIPT}
            </pre>
          </div>
        )}

        {/* Remote URL, Token & Region Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label
              htmlFor={`${testIdPrefix}-url-input`}
              className="block text-[11px] text-[#A1A09A] mb-1"
            >
              REMOTE_BOT_NODE_URL (Oracle A1 / Caddy Gateway)
            </label>
            <input
              id={`${testIdPrefix}-url-input`}
              type="text"
              data-testid="oracle-remote-node-url-input"
              disabled={!isOwner}
              value={draft.remoteBotNodeUrl}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, remoteBotNodeUrl: e.target.value }))
              }
              placeholder="https://bot.quorum.app or http://YOUR_ORACLE_IP:3000"
              className="w-full px-3 py-2 rounded-md bg-[#0D0D0C] border border-[#242422] text-[#F5F5F3] text-xs focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor={`${testIdPrefix}-token-input`}
              className="block text-[11px] text-[#A1A09A] mb-1"
            >
              BOTCTL_API_TOKEN (Active: {tokenMasked})
            </label>
            <div className="relative flex items-center">
              <input
                id={`${testIdPrefix}-token-input`}
                type={showToken ? 'text' : 'password'}
                data-testid="oracle-botctl-token-input"
                disabled={!isOwner}
                value={draft.botctlApiToken}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, botctlApiToken: e.target.value }))
                }
                placeholder={`Keep existing (${tokenMasked}) or paste new token`}
                className="w-full pl-3 pr-9 py-2 rounded-md bg-[#0D0D0C] border border-[#242422] text-[#F5F5F3] text-xs focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                aria-label={showToken ? 'Hide token' : 'Show token'}
                onClick={() => setShowToken((v) => !v)}
                className="absolute right-2 p-1 text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
              >
                {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor={`${testIdPrefix}-region-select`}
              className="block text-[11px] text-[#A1A09A] mb-1"
            >
              Oracle Home Region
            </label>
            <select
              id={`${testIdPrefix}-region-select`}
              data-testid="oracle-region-select"
              value={draft.regionLabel}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, regionLabel: e.target.value }))
              }
              className="w-full px-2.5 py-2 rounded-md bg-[#0D0D0C] border border-[#242422] text-[#F5F5F3] text-xs focus:outline-none focus:border-[#10B981]"
            >
              <option value="US East (Ashburn) · us-ashburn-1">
                US East (Ashburn) · A1 High Cap
              </option>
              <option value="US West (Phoenix) · us-phoenix-1">
                US West (Phoenix) · A1 High Cap
              </option>
              <option value="US Midwest (Chicago) · us-chicago-1">
                US Midwest (Chicago)
              </option>
              <option value="EU Central (Frankfurt) · eu-frankfurt-1">
                EU Central (Frankfurt)
              </option>
            </select>
          </div>
        </div>

        {/* Save, Ping & Proxied Route List */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#A1A09A]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
            <span data-testid="oracle-connector-status-text" className="text-[#F5F5F3]">
              {statusLabel}
            </span>
            <span>·</span>
            <span>
              Proxied routes:{' '}
              {ORACLE_REMOTE_PROXIED_ROUTES.map((r) =>
                r === '/api/krypt-data' ? '/api/telemetry' : r
              ).join(' · ')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="oracle-test-node-ping-btn"
              disabled={isPinging}
              onClick={() => void handlePingNode()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1C1C1A] border border-[#242422] text-[#F5F5F3] hover:border-[#10B981] text-xs cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#10B981] ${isPinging ? 'animate-spin' : ''}`} />
              <span>{isPinging ? 'Pinging (2s)...' : 'Ping 24/7 Node'}</span>
            </button>

            <button
              type="button"
              data-testid="oracle-save-node-config-btn"
              disabled={isSaving || !isOwner}
              onClick={() => void handleSaveConfig()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#10B981] hover:bg-[#059669] text-[#04120a] font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Node URL & Token'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Card 2: Live 3-Server Topology Status Card (Solid .krypt-card per Rule 2) */}
      <div
        data-testid="oracle-three-server-topology-card"
        className="krypt-card p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#242422]">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F3] flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#10B981]" />
              <span>Live 3-Server Always Free Topology + 2 Autonomous Databases</span>
            </h3>
            <p className="text-[11px] text-[#A1A09A]">
              Region: {topology.regionLabel} · Monthly Bill: <strong className="text-[#10B981]">$0.00/mo Forever</strong>
            </p>
          </div>
          <span className="text-[11px] text-[#10B981] font-semibold">
            ● 3 VMs + 2 DBs Always Free Eligible
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {topology.nodes.map((node) => (
            <div
              key={node.id}
              data-testid={`oracle-topology-node-${node.id}`}
              className="p-3.5 rounded-md bg-[#0D0D0C] border border-[#242422] flex flex-col justify-between space-y-2.5"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F5F5F3] text-xs">
                    {node.nodeTitle}
                  </span>
                  <span className="text-[10px] text-[#10B981] font-bold shrink-0">
                    ● {node.latencyMs}ms
                  </span>
                </div>
                <div className="text-[10.5px] text-[#A1A09A]">
                  {node.shapeBadge} · <strong className="text-[#F5F5F3]">{node.cpuRamSpec}</strong>
                </div>
                <p className="text-[11px] text-[#E2E8F0] leading-snug pt-1">
                  {node.roleSummary}
                </p>
              </div>

              <div className="pt-2 border-t border-[#242422] space-y-1 text-[10.5px] text-[#A1A09A]">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <span>Uptime: <strong className="text-[#10B981]">{node.uptimePct}%</strong> ({node.uptimeDurationLabel})</span>
                  <span>CPU: <strong className="text-[#F5F5F3]">{node.cpuLoadPct}%</strong></span>
                </div>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <span>RAM: <strong className="text-[#F5F5F3]">{node.ramUsedLabel}</strong></span>
                  <span className="text-[#10B981]">{node.bandwidthOrThroughputLabel}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {!compact && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {topology.databases.map((dbItem) => (
              <div
                key={dbItem.id}
                data-testid={`oracle-topology-db-${dbItem.id}`}
                className="p-3 rounded-md bg-[#0D0D0C] border border-[#242422] flex items-start justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F5F5F3]">
                    <Database className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>{dbItem.title}</span>
                  </div>
                  <p className="text-[11px] text-[#A1A09A]">{dbItem.contentsSummary}</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] font-bold text-[#10B981]">{dbItem.storageSpec}</div>
                  <div className="text-[10px] text-[#A1A09A]">{dbItem.usedLabel}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
