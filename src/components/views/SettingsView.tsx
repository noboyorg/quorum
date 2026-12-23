import React, { useState } from 'react';
import { Activity, RotateCcw, Settings, Trash2, Wrench, Zap } from 'lucide-react';
import {
  buildCouncilHudLatencySnapshot,
  clampPersonaLatencyThresholdMs,
  COUNCIL_PERSONA_IDS,
  createInitialAppConfig,
  clearFaultAndResumeState,
  DataDeletionReceipt,
  DEFAULT_PERSONA_LATENCY_THRESHOLD_MS,
  executeLocalDataDeletionRequest,
  getCouncilModelShortName,
  HubMode,
  KryptAppConfig,
  latchEmergencyKillSwitch,
  MAX_PERSONA_LATENCY_THRESHOLD_MS,
  MIN_PERSONA_LATENCY_THRESHOLD_MS,
  PERSONA_LATENCY_THRESHOLD_PRESETS_MS,
  resetAllPersonaLatencyThresholdOverrides,
  resolvePersonaLatencyThreshold,
   resolvePersonaModelId,
  setGlobalLatencyThreshold,
  setPersonaLatencyThresholdOverride,
  SimulationState,
} from '../../simulation/engine';

const PERSONA_ACCENT_COLORS: Record<string, string> = {
  DOUBT: '#94A3B8',
  PANIC: '#FB7185',
  GREED: '#34D399',
  FOMO: '#F472B6',
  'THE QUANT': '#60A5FA',
  RISK: '#FBBF24',
  'CHAIR MOGGY': '#00F59B',
};

interface SettingsViewProps {
  simState: SimulationState;
  config: KryptAppConfig;
  onUpdateSimState: (updater: (prev: SimulationState) => SimulationState) => void;
  onUpdateConfig: (updater: (prev: KryptAppConfig) => KryptAppConfig) => void;
  onSelectHubMode: (mode: HubMode) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  simState,
  config,
  onUpdateSimState,
  onUpdateConfig,
  onSelectHubMode,
}) => {
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [deletionReceipt, setDeletionReceipt] =
    useState<DataDeletionReceipt | null>(null);

  const globalThresholdMs = clampPersonaLatencyThresholdMs(
    config.globalLatencyThresholdMs ?? DEFAULT_PERSONA_LATENCY_THRESHOLD_MS
  );
  const hudLatency = buildCouncilHudLatencySnapshot(
    config,
    simState.signalsScanned % 60,
    {
      simulateDegradedSpikes: true,
    }
  );

  const handleGlobalThresholdChange = (nextMs: number) => {
    const clamped = clampPersonaLatencyThresholdMs(nextMs);
    onUpdateConfig((prev) => setGlobalLatencyThreshold(prev, clamped));
    setStatusToast(
      `Global default latency warning threshold set to >${clamped}ms.`
    );
  };

  const handlePersonaThresholdOverride = (personaId: string, nextMs: number) => {
    const clamped = clampPersonaLatencyThresholdMs(nextMs);
    onUpdateConfig((prev) =>
      setPersonaLatencyThresholdOverride(prev, personaId, clamped)
    );
    setStatusToast(
      `${personaId} latency warning threshold overridden to >${clamped}ms.`
    );
  };

  const handleResetPersonaThresholdOverride = (personaId: string) => {
    onUpdateConfig((prev) =>
      setPersonaLatencyThresholdOverride(prev, personaId, null)
    );
    setStatusToast(
      `${personaId} latency threshold reset to inherit global default (>${globalThresholdMs}ms).`
    );
  };

  const handleResetAllPersonaThresholdOverrides = () => {
    onUpdateConfig((prev) => resetAllPersonaLatencyThresholdOverrides(prev));
    setStatusToast(
      `All individual persona latency threshold overrides cleared (inheriting >${globalThresholdMs}ms global default).`
    );
  };

  const handleClearFault = () => {
    onUpdateSimState((prev) => clearFaultAndResumeState(prev));
    setStatusToast('Fault latch cleared! Top header is now RUNNING · Engine online.');
  };

  const handleToggleMasterRunning = () => {
    if (simState.botAlive) {
      onUpdateSimState((prev) => latchEmergencyKillSwitch(prev));
      setStatusToast('Master Engine switched to PAUSED.');
    } else {
      onUpdateSimState((prev) => clearFaultAndResumeState(prev));
      setStatusToast('Master Engine switched to RUNNING.');
    }
  };

  const handleRestoreDefaults = () => {
    const def = createInitialAppConfig();
    onUpdateConfig(() => def);
    onUpdateSimState((prev) => ({ ...prev, maxPositions: def.maxOpenPositions }));
    setStatusToast('Factory defaults restored across all settings panels.');
  };

  const handleDeleteLocalData = () => {
    const receipt = executeLocalDataDeletionRequest();
    const def = createInitialAppConfig();
    onUpdateConfig(() => def);
    onUpdateSimState((prev) => ({ ...prev, maxPositions: def.maxOpenPositions }));
    setDeletionReceipt(receipt);
    setStatusToast(receipt.confirmationMessage);
  };

  return (
    <section
      aria-label="Engine, Risk, 3D Graphics and Fault Control Center"
      data-testid="settings-view"
      className="h-full w-full overflow-y-auto p-4 md:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Settings className="w-5 h-5 text-[#A855F7]" />
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Settings · Engine, Risk & 3D Graphics Control Center
            </h1>
            <p className="text-xs text-[#A78BFA]">
              Live two-way binding to execution state, position sizing guardrails, and 3D renderer parameters.
            </p>
          </div>
        </div>

        {statusToast && (
          <div
            role="status"
            data-testid="settings-status-toast"
            className="px-3.5 py-1.5 rounded-xl bg-[#00F59B]/15 border border-[#00F59B]/50 font-mono-num text-xs text-[#00F59B]"
          >
            ✔ {statusToast}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Panel 1: Engine & Fault Latch Control */}
        <div className="krypt-card p-4 space-y-3.5">
          <div className="text-xs font-bold uppercase tracking-wide text-white">
            1. ENGINE & FAULT LATCH CONTROL
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[#120926]/80 border border-[#8B5CF6]/25">
            <div>
              <div className="text-xs font-bold text-white">Master Engine Status</div>
              <div className="text-[11px] font-mono-num text-[#A78BFA]">
                Current:{' '}
                {simState.botAlive
                  ? 'RUNNING · Engine online'
                  : simState.apiOk && /FAULT|KILL/i.test(String(simState.botStatus || ''))
                    ? simState.botStatus
                    : 'PAPER / STANDBY (No fault latch)'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleMasterRunning}
              className={`px-3.5 py-1.5 rounded-lg font-mono-num text-xs font-bold border cursor-pointer ${
                simState.botAlive
                  ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                  : 'bg-[#FF3B5C]/20 border-[#FF3B5C] text-[#FF3B5C]'
              }`}
            >
              {simState.botAlive ? 'RUNNING' : 'PAUSED'}
            </button>
          </div>

          <button
            type="button"
            data-testid="settings-clear-fault-btn"
            onClick={handleClearFault}
            className="w-full py-3 px-4 rounded-xl font-mono-num text-xs font-extrabold uppercase tracking-wide bg-[#00F59B]/20 border-2 border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(0,245,155,0.25)] transition-all cursor-pointer"
          >
            <Wrench className="w-4 h-4" />
            <span>Clear Fault Latch & Resume Trading</span>
          </button>

          <label className="flex items-center justify-between p-3 rounded-xl bg-[#120926]/60 border border-[#8B5CF6]/20 text-xs cursor-pointer">
            <span className="text-white">Auto-Restart on WebSocket Drop</span>
            <input
              type="checkbox"
              checked={config.autoRestartWs}
              onChange={(e) =>
                onUpdateConfig((prev) => ({ ...prev, autoRestartWs: e.target.checked }))
              }
              className="accent-[#00F59B]"
            />
          </label>
        </div>

        {/* Panel 2: Risk & Position Sizing Guardrails */}
        <div className="krypt-card p-4 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wide text-white">
            2. RISK & POSITION SIZING GUARDRAILS
          </div>

          <div>
            <label className="flex justify-between text-xs text-[#A78BFA]">
              <span>Max Open Positions</span>
              <strong className="font-mono-num text-white">{config.maxOpenPositions}</strong>
            </label>
            <input
              type="range"
              min={1}
              max={50}
              aria-label="Max Open Positions"
              value={config.maxOpenPositions}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdateConfig((prev) => ({ ...prev, maxOpenPositions: v }));
                onUpdateSimState((prev) => ({ ...prev, maxPositions: v }));
              }}
              className="w-full mt-1 accent-[#A855F7] cursor-pointer"
            />
          </div>

          <div>
            <label className="flex justify-between text-xs text-[#A78BFA]">
              <span>Fixed Order Qty (1–100 contracts)</span>
              <strong className="font-mono-num text-white">
                {config.fixedOrderQty} {config.fixedOrderQty === 1 ? 'contract' : 'contracts'}
              </strong>
            </label>
            <input
              type="range"
              min={1}
              max={100}
              aria-label="Fixed Order Qty"
              value={config.fixedOrderQty}
              onChange={(e) =>
                onUpdateConfig((prev) => ({ ...prev, fixedOrderQty: Number(e.target.value) }))
              }
              className="w-full mt-1 accent-[#A855F7] cursor-pointer"
            />
          </div>

          <div>
            <label className="flex justify-between text-xs text-[#A78BFA]">
              <span>Min Claimed Edge to Buy</span>
              <strong className="font-mono-num text-[#00F59B]">
                +{config.minClaimedEdgeCents.toFixed(1)}¢
              </strong>
            </label>
            <input
              type="range"
              min={0.5}
              max={15.0}
              step={0.5}
              aria-label="Min Claimed Edge to Buy"
              value={config.minClaimedEdgeCents}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  minClaimedEdgeCents: Number(e.target.value),
                }))
              }
              className="w-full mt-1 accent-[#00F59B] cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[11px] text-[#A78BFA] block mb-1">
                Daily Stop-Loss Limit ($)
              </label>
              <input
                type="number"
                min={5}
                max={10000}
                aria-label="Daily Stop-Loss Limit"
                value={config.dailyStopLossUsd}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  onUpdateConfig((prev) => ({
                    ...prev,
                    dailyStopLossUsd: Number.isFinite(parsed)
                      ? Math.min(10000, Math.max(5, Math.round(parsed)))
                      : 50,
                  }));
                }}
                className="w-full px-3 py-1.5 rounded-lg bg-[#080512] border border-[#A855F7]/40 font-mono-num text-xs text-white"
              />
            </div>

            <div>
              <label className="text-[11px] text-[#A78BFA] block mb-1">
                Daily Take-Profit Target ($)
              </label>
              <input
                type="number"
                min={20}
                max={50000}
                aria-label="Daily Take-Profit Target"
                value={config.dailyTakeProfitUsd}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  onUpdateConfig((prev) => ({
                    ...prev,
                    dailyTakeProfitUsd: Number.isFinite(parsed)
                      ? Math.min(50000, Math.max(20, Math.round(parsed)))
                      : 500,
                  }));
                }}
                className="w-full px-3 py-1.5 rounded-lg bg-[#080512] border border-[#A855F7]/40 font-mono-num text-xs text-white"
              />
            </div>
          </div>
        </div>

        {/* Panel 3: 3D Agent Hub & Renderer Settings */}
        <div className="krypt-card p-4 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wide text-white">
            3. 3D AGENT HUB & RENDERER SETTINGS
          </div>

          <div>
            <span className="text-xs text-[#A78BFA] block mb-1.5">Default 3D Mode</span>
            <div className="grid grid-cols-3 gap-2 font-mono-num text-xs">
              {(
                [
                  { mode: 'ship', label: '🚀 Spaceship' },
                  { mode: 'council', label: '⚖️ The Council' },
                  { mode: 'cine', label: '🌌 Cinematic' },
                ] as const
              ).map((m) => (
                <button
                  key={m.mode}
                  type="button"
                  onClick={() => {
                    onUpdateConfig((prev) => ({ ...prev, defaultHubMode: m.mode }));
                    onSelectHubMode(m.mode);
                  }}
                  className={`py-2 rounded-lg border cursor-pointer ${
                    config.defaultHubMode === m.mode
                      ? 'bg-[#A855F7]/25 border-[#A855F7] text-white font-bold'
                      : 'bg-[#120926] border-[#8B5CF6]/25 text-[#A78BFA]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="flex justify-between text-xs text-[#A78BFA]">
              <span>Tone Mapping Exposure (ACESFilmic)</span>
              <strong className="font-mono-num text-white">
                {config.toneMappingExposure.toFixed(2)}
              </strong>
            </label>
            <input
              type="range"
              min={0.5}
              max={1.2}
              step={0.05}
              aria-label="Tone Mapping Exposure"
              value={config.toneMappingExposure}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  toneMappingExposure: Number(e.target.value),
                }))
              }
              className="w-full mt-1 accent-[#A855F7] cursor-pointer"
            />
          </div>

          <div>
            <label className="flex justify-between text-xs text-[#A78BFA]">
              <span>Bloom Intensity Cap (0.0 – 0.5)</span>
              <strong className="font-mono-num text-white">
                {config.bloomIntensity.toFixed(2)}
              </strong>
            </label>
            <input
              type="range"
              min={0.0}
              max={0.5}
              step={0.02}
              aria-label="Bloom Intensity"
              value={config.bloomIntensity}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  bloomIntensity: Number(e.target.value),
                }))
              }
              className="w-full mt-1 accent-[#22D3EE] cursor-pointer"
            />
          </div>

          <label className="flex items-center justify-between p-2.5 rounded-xl bg-[#120926]/60 border border-[#8B5CF6]/20 text-xs cursor-pointer">
            <span className="text-white">Show FPS & Particle Telemetry Counter</span>
            <input
              type="checkbox"
              checked={config.showFpsCounter}
              onChange={(e) =>
                onUpdateConfig((prev) => ({ ...prev, showFpsCounter: e.target.checked }))
              }
              className="accent-[#00F59B]"
            />
          </label>
        </div>

        {/* Panel 4: Sound & Notifications */}
        <div className="krypt-card p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wide text-white">
              4. SOUND & NOTIFICATIONS
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-[#120926]/60 border border-[#8B5CF6]/20 text-xs cursor-pointer">
              <span className="text-white">Synthesized UI & Gavel Audio Effects</span>
              <input
                type="checkbox"
                checked={config.soundEffectsEnabled}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    soundEffectsEnabled: e.target.checked,
                  }))
                }
                className="accent-[#00F59B]"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-[#120926]/60 border border-[#8B5CF6]/20 text-xs cursor-pointer">
              <span className="text-white">Whale & Momentum Toast Popups</span>
              <input
                type="checkbox"
                checked={config.whaleToastPopups}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    whaleToastPopups: e.target.checked,
                  }))
                }
                className="accent-[#00F59B]"
              />
            </label>
          </div>

          {deletionReceipt && (
            <div
              role="alert"
              data-testid="settings-data-deletion-receipt"
              data-receipt-id={deletionReceipt.receiptId}
              className="p-3 rounded-xl bg-[#082824]/90 border border-[#00F59B] font-mono-num text-xs text-[#00F59B] space-y-1"
            >
              <div className="font-bold">
                ✔ DATA DELETED ({deletionReceipt.receiptId})
              </div>
              <div className="text-[11px] text-[#E2E8F0]">
                Cleared: {deletionReceipt.clearedStorageKeys.join(', ')}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="w-full py-2.5 px-3 rounded-xl font-mono-num text-xs font-bold bg-[#150c2c] border border-[#A855F7]/40 text-[#E9D5FF] hover:border-[#A855F7] flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restore Factory Defaults</span>
            </button>

            <button
              type="button"
              data-testid="settings-delete-my-data-btn"
              onClick={handleDeleteLocalData}
              className="w-full py-2.5 px-3 rounded-xl font-mono-num text-xs font-bold bg-[#FF3B5C]/20 border border-[#FF3B5C] text-[#FF3B5C] hover:bg-[#FF3B5C]/30 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Delete My Local Data</span>
            </button>
          </div>
        </div>

        {/* Panel 5: Persona Latency Warning Thresholds (Individual Overrides) */}
        <div
          data-testid="settings-persona-latency-thresholds-panel"
          data-global-threshold-ms={globalThresholdMs}
          data-custom-override-count={hudLatency.customOverrideCount}
          data-flashing-count={hudLatency.flashingCount}
          className="krypt-card p-4 space-y-4 lg:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#8B5CF6]/20 pb-3">
            <div className="flex items-start gap-2.5">
              <Activity className="w-4 h-4 text-[#00F59B] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-white">
                  5. PERSONA LATENCY WARNING THRESHOLDS (INDIVIDUAL OVERRIDES)
                </div>
                <p className="text-[11px] text-[#A78BFA] mt-0.5">
                  Configure the default global latency flash threshold or set per-persona warning thresholds ({MIN_PERSONA_LATENCY_THRESHOLD_MS}ms–{MAX_PERSONA_LATENCY_THRESHOLD_MS}ms) that override the global threshold across the 3D Council HUD and AI Agents Studio.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px]">
              <span
                data-testid="settings-global-latency-threshold-badge"
                className="px-2.5 py-1 rounded-lg bg-[#120926] border border-[#8B5CF6]/40 text-[#E9D5FF]"
              >
                Global Default: <strong className="text-[#00F59B]">&gt;{globalThresholdMs}ms</strong>
              </span>
              <span
                data-testid="settings-persona-override-count-badge"
                className={`px-2.5 py-1 rounded-lg border ${
                  hudLatency.customOverrideCount > 0
                    ? 'bg-[#22D3EE]/15 border-[#22D3EE]/60 text-[#22D3EE] font-bold'
                    : 'bg-[#120926] border-[#8B5CF6]/30 text-[#A78BFA]'
                }`}
              >
                Individual Overrides: <strong>{hudLatency.customOverrideCount}/{COUNCIL_PERSONA_IDS.length}</strong>
              </span>
              <span
                data-testid="settings-latency-flashing-count-badge"
                className={`px-2.5 py-1 rounded-lg border ${
                  hudLatency.flashingCount > 0
                    ? 'bg-[#FF3B5C]/20 border-[#FF3B5C] text-[#FF3B5C] font-bold'
                    : 'bg-[#00F59B]/15 border-[#00F59B]/50 text-[#00F59B]'
                }`}
              >
                ⚡ Live Flashing: <strong>{hudLatency.flashingCount}</strong>
              </span>
              <button
                type="button"
                data-testid="settings-reset-all-latency-overrides-btn"
                disabled={hudLatency.customOverrideCount === 0}
                onClick={handleResetAllPersonaThresholdOverrides}
                className={`px-2.5 py-1 rounded-lg border font-bold transition-all ${
                  hudLatency.customOverrideCount > 0
                    ? 'bg-[#A855F7]/20 border-[#A855F7] text-white hover:bg-[#A855F7]/30 cursor-pointer'
                    : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/45 cursor-not-allowed'
                }`}
              >
                Reset All Overrides to Global
              </button>
            </div>
          </div>

          {/* Global Default Latency Threshold Control Row */}
          <div
            data-testid="settings-global-latency-threshold-control"
            className="p-3 rounded-xl bg-[#120926]/85 border border-[#8B5CF6]/30 flex flex-col md:flex-row md:items-center justify-between gap-3"
          >
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Default Global Persona Latency Warning Threshold</span>
              </div>
              <div className="text-[11px] text-[#A78BFA]">
                Applied to all Council personas that do not have an active individual threshold override.
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 font-mono-num">
              <div className="flex items-center gap-2 min-w-[200px]">
                <input
                  type="range"
                  min={MIN_PERSONA_LATENCY_THRESHOLD_MS}
                  max={MAX_PERSONA_LATENCY_THRESHOLD_MS}
                  step={5}
                  aria-label="Global Default Persona Latency Threshold (ms)"
                  data-testid="settings-global-latency-threshold-slider"
                  value={globalThresholdMs}
                  onChange={(e) => handleGlobalThresholdChange(Number(e.target.value))}
                  className="w-32 sm:w-40 accent-[#00F59B] cursor-pointer"
                />
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={MIN_PERSONA_LATENCY_THRESHOLD_MS}
                    max={MAX_PERSONA_LATENCY_THRESHOLD_MS}
                    step={5}
                    aria-label="Global Default Latency Threshold Input (ms)"
                    data-testid="settings-global-latency-threshold-input"
                    value={globalThresholdMs}
                    onChange={(e) =>
                      handleGlobalThresholdChange(
                        Number(e.target.value) || DEFAULT_PERSONA_LATENCY_THRESHOLD_MS
                      )
                    }
                    className="w-16 px-2 py-1 rounded-lg bg-[#080512] border border-[#00F59B]/50 text-xs font-bold text-white text-right tabular-nums"
                  />
                  <span className="text-xs text-[#A78BFA]">ms</span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {PERSONA_LATENCY_THRESHOLD_PRESETS_MS.map((presetMs) => (
                  <button
                    key={presetMs}
                    type="button"
                    data-testid={`settings-global-threshold-preset-${presetMs}`}
                    onClick={() => handleGlobalThresholdChange(presetMs)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-bold tabular-nums cursor-pointer transition-all ${
                      globalThresholdMs === presetMs
                        ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                        : 'bg-[#080512] border-[#8B5CF6]/30 text-[#C4B5FD] hover:border-[#00F59B]/60'
                    }`}
                  >
                    {presetMs}ms
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Individual Per-Persona Latency Threshold Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {COUNCIL_PERSONA_IDS.map((personaId) => {
              const resolved = resolvePersonaLatencyThreshold(
                personaId,
                config,
                globalThresholdMs
              );
              const pLat = hudLatency.byPersona[personaId];
              const flash = pLat.latencyFlash;
              const routedModelId = resolvePersonaModelId(personaId, config);
              const modelShortName = getCouncilModelShortName(routedModelId);
              const accentColor = PERSONA_ACCENT_COLORS[personaId] || '#A855F7';

              return (
                <div
                  key={personaId}
                  data-testid={`settings-persona-latency-card-${personaId}`}
                  data-persona-id={personaId}
                  data-threshold-ms={resolved.thresholdMs}
                  data-is-override={String(resolved.isCustomOverride)}
                  data-threshold-source={resolved.thresholdSource}
                  data-should-flash={String(flash.shouldFlash)}
                  className={`p-3 rounded-xl border transition-all flex flex-col justify-between gap-2.5 ${
                    flash.shouldFlash
                      ? flash.severity === 'critical-flash'
                        ? 'bg-[#1A081C]/90 border-[#FF3B5C] shadow-[0_0_14px_rgba(255,59,92,0.22)]'
                        : 'bg-[#1A1016]/90 border-[#F59E0B] shadow-[0_0_12px_rgba(245,158,11,0.20)]'
                      : resolved.isCustomOverride
                        ? 'bg-[#120926]/95 border-[#22D3EE]/70 shadow-[0_0_12px_rgba(34,211,238,0.14)]'
                        : 'bg-[#120926]/70 border-[#8B5CF6]/25'
                  }`}
                >
                  <div className="space-y-2">
                    {/* Persona Header Row */}
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: accentColor }}
                        />
                        <span className="text-xs font-bold text-white truncate">
                          {personaId}
                        </span>
                      </div>
                      <span
                        data-testid={`settings-persona-threshold-source-${personaId}`}
                        className={`px-1.5 py-0.5 rounded border font-mono-num text-[10px] leading-tight font-bold uppercase tracking-tight shrink-0 ${
                          resolved.isCustomOverride
                            ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE]'
                            : 'bg-[#080512] border-[#8B5CF6]/35 text-[#A78BFA]'
                        }`}
                      >
                        {resolved.isCustomOverride ? 'CUSTOM OVERRIDE' : 'GLOBAL DEFAULT'}
                      </span>
                    </div>

                    {/* Routed Model & Live Telemetry vs Threshold Status */}
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#080512]/90 border border-[#8B5CF6]/20 flex items-center justify-between gap-2 font-mono-num text-[10.5px]">
                      <div className="truncate">
                        <span className="text-[#C4B5FD]">{modelShortName}</span>
                        <span className="text-[#A78BFA]/80"> · {pLat.currentLatencyMs}ms</span>
                      </div>
                      <span
                        data-testid={`settings-persona-flash-preview-${personaId}`}
                        className={`font-bold shrink-0 ${
                          flash.shouldFlash
                            ? flash.severity === 'critical-flash'
                              ? 'text-[#FF3B5C]'
                              : 'text-[#F59E0B]'
                            : 'text-[#00F59B]'
                        }`}
                      >
                        {flash.shouldFlash
                          ? `⚡ +${flash.exceededByMs}ms`
                          : '✔ NOMINAL'}
                      </span>
                    </div>

                    {/* Slider + Numeric Input */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono-num">
                        <label
                          htmlFor={`persona-latency-slider-${personaId}`}
                          className="text-[#A78BFA]"
                        >
                          Warning Threshold
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={MIN_PERSONA_LATENCY_THRESHOLD_MS}
                            max={MAX_PERSONA_LATENCY_THRESHOLD_MS}
                            step={5}
                            aria-label={`${personaId} Latency Threshold Input (ms)`}
                            data-testid={`settings-persona-threshold-input-${personaId}`}
                            value={resolved.thresholdMs}
                            onChange={(e) =>
                              handlePersonaThresholdOverride(
                                personaId,
                                Number(e.target.value) || globalThresholdMs
                              )
                            }
                            className={`w-14 px-1.5 py-0.5 rounded bg-[#080512] border text-right text-xs font-bold tabular-nums ${
                              resolved.isCustomOverride
                                ? 'border-[#22D3EE] text-[#22D3EE]'
                                : 'border-[#A855F7]/40 text-white'
                            }`}
                          />
                          <span className="text-[10px] text-[#A78BFA]">ms</span>
                        </div>
                      </div>
                      <input
                        id={`persona-latency-slider-${personaId}`}
                        type="range"
                        min={MIN_PERSONA_LATENCY_THRESHOLD_MS}
                        max={MAX_PERSONA_LATENCY_THRESHOLD_MS}
                        step={5}
                        aria-label={`${personaId} Latency Warning Threshold (ms)`}
                        data-testid={`settings-persona-threshold-slider-${personaId}`}
                        value={resolved.thresholdMs}
                        onChange={(e) =>
                          handlePersonaThresholdOverride(
                            personaId,
                            Number(e.target.value)
                          )
                        }
                        className="w-full accent-[#22D3EE] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Quick Presets & Use Global Reset */}
                  <div className="pt-1.5 border-t border-[#8B5CF6]/15 flex items-center justify-between gap-1 font-mono-num text-[10px]">
                    <div className="flex items-center gap-1">
                      {[35, 100, 150, 220].map((presetMs) => (
                        <button
                          key={presetMs}
                          type="button"
                          data-testid={`settings-persona-preset-${personaId}-${presetMs}`}
                          onClick={() =>
                            handlePersonaThresholdOverride(personaId, presetMs)
                          }
                          className={`px-1.5 py-0.5 rounded border tabular-nums cursor-pointer transition-colors ${
                            resolved.isCustomOverride &&
                            resolved.thresholdMs === presetMs
                              ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE] font-bold'
                              : 'bg-[#080512] border-[#8B5CF6]/25 text-[#C4B5FD] hover:border-[#22D3EE]/60'
                          }`}
                        >
                          {presetMs}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      data-testid={`settings-persona-threshold-reset-${personaId}`}
                      disabled={!resolved.isCustomOverride}
                      onClick={() => handleResetPersonaThresholdOverride(personaId)}
                      title={
                        resolved.isCustomOverride
                          ? `Clear custom override and inherit global threshold (>${globalThresholdMs}ms)`
                          : `Already inheriting global threshold (>${globalThresholdMs}ms)`
                      }
                      className={`px-1.5 py-0.5 rounded border font-bold transition-all shrink-0 ${
                        resolved.isCustomOverride
                          ? 'bg-[#A855F7]/20 border-[#A855F7] text-[#E9D5FF] hover:bg-[#A855F7]/35 cursor-pointer'
                          : 'bg-transparent border-transparent text-[#A78BFA]/40 cursor-not-allowed'
                      }`}
                    >
                      Use Global
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
