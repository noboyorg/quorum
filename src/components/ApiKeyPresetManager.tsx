import React, { useMemo, useState } from 'react';
import { CheckCircle2, Lock, Shield, Trash2 } from 'lucide-react';
import {
  type ApiKeyPreset,
  type ApiKeyPresetKalshiEnv,
  deleteApiKeyPreset,
  loadApiKeyPresets,
  sanitizeMaskedKeyIdLabel,
  sanitizeReferralCode,
  saveApiKeyPreset,
} from '../utils/apiKeyPresets';

export interface ApiKeyPresetManagerProps {
  currentKalshiEnv: ApiKeyPresetKalshiEnv;
  currentMaskedKeyIdLabel: string;
  currentReferralCode: string;
  onApplyPreset: (preset: ApiKeyPreset) => void;
}

const ENV_BADGE_STYLES: Record<
  ApiKeyPresetKalshiEnv,
  { label: string; className: string }
> = {
  demo: {
    label: 'DEMO',
    className:
      'bg-[#00F59B]/15 border-[#00F59B]/50 text-[#00F59B]',
  },
  prod: {
    label: 'PRODUCTION',
    className:
      'bg-[#EF4444]/20 border-[#EF4444]/60 text-[#FCA5A5]',
  },
  sim: {
    label: 'SIMULATION',
    className:
      'bg-[#A855F7]/20 border-[#A855F7]/50 text-[#E9D5FF]',
  },
};

/**
 * Custom API Key Configuration Preset Manager.
 * By design, this component ONLY receives and persists non-secret metadata:
 * preset name, Kalshi environment (Demo/Production/Simulation), masked Key ID label,
 * and referral code. Raw .pem keys, AI API keys, and Bot Control tokens are never
 * passed into this component or written to browser storage.
 */
export const ApiKeyPresetManager: React.FC<ApiKeyPresetManagerProps> = ({
  currentKalshiEnv,
  currentMaskedKeyIdLabel,
  currentReferralCode,
  onApplyPreset,
}) => {
  const [presets, setPresets] = useState<ApiKeyPreset[]>(() => loadApiKeyPresets());
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const safeMaskedPreview = useMemo(
    () => sanitizeMaskedKeyIdLabel(currentMaskedKeyIdLabel),
    [currentMaskedKeyIdLabel]
  );
  const safeReferralPreview = useMemo(
    () => sanitizeReferralCode(currentReferralCode) || 'NONE',
    [currentReferralCode]
  );

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStatusMessage(null);

    const result = saveApiKeyPreset({
      name: presetNameInput,
      kalshiEnv: currentKalshiEnv,
      maskedKeyIdLabel: safeMaskedPreview,
      referralCode: currentReferralCode,
    });

    if (!result.ok || 'error' in result) {
      setFormError('error' in result ? result.error : 'Unable to save preset.');
      return;
    }

    setPresets(result.presets);
    setActivePresetId(result.preset.id);
    setPresetNameInput('');
    setStatusMessage(`Saved preset "${result.preset.name}" (non-secret metadata only).`);
  };

  const handleLoadPreset = (preset: ApiKeyPreset) => {
    setFormError(null);
    setActivePresetId(preset.id);
    onApplyPreset(preset);
    setStatusMessage(`Loaded preset "${preset.name}".`);
  };

  const handleDeletePreset = (preset: ApiKeyPreset) => {
    setFormError(null);
    const updated = deleteApiKeyPreset(preset.id);
    setPresets(updated);
    if (activePresetId === preset.id) {
      setActivePresetId(null);
    }
    setStatusMessage(`Deleted preset "${preset.name}".`);
  };

  return (
    <div
      data-testid="api-key-presets-panel"
      className="krypt-card p-4 md:p-5 space-y-3.5 border border-[#8B5CF6]/45 bg-[#120926]/85"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#00F59B]" />
            <h2 className="text-xs font-bold uppercase tracking-wide text-white">
              Custom API Key Configuration Presets
            </h2>
          </div>
          <p className="text-[11px] text-[#C4B5FD] leading-relaxed">
            Save and switch non-secret environment profiles (Kalshi Demo/Production, masked Key ID label, and referral code).
          </p>
        </div>

        <span
          data-testid="api-key-presets-security-badge"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#080512] border border-[#00F59B]/40 font-mono-num text-[10px] font-semibold text-[#00F59B]"
        >
          <Lock className="w-3 h-3" />
          <span>Non-Secret Metadata Only · Zero Keys in Browser Storage</span>
        </span>
      </div>

      {/* Save Current Non-Secret Profile Form */}
      <form
        onSubmit={handleSavePreset}
        className="p-3 rounded-xl bg-[#080512] border border-[#8B5CF6]/35 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono-num text-[10px] text-[#A78BFA]">
          <span>
            Snapshot to save:{' '}
            <strong className="text-white uppercase">{currentKalshiEnv}</strong>
            {' · '}Key Label:{' '}
            <strong className="text-[#00F59B]">{safeMaskedPreview}</strong>
            {' · '}Referral:{' '}
            <strong className="text-[#E9D5FF]">{safeReferralPreview}</strong>
          </span>
          <span className="text-[#94A3B8]">
            .pem, AI keys &amp; BotCtl tokens excluded
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <label htmlFor="api-key-preset-name-input" className="sr-only">
            Preset Name
          </label>
          <input
            id="api-key-preset-name-input"
            data-testid="api-key-preset-name-input"
            type="text"
            value={presetNameInput}
            onChange={(e) => {
              setPresetNameInput(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="Preset name (e.g. NYC Desk Demo, Evening Prod)"
            maxLength={48}
            className="flex-1 px-3 py-2 rounded-lg bg-[#120926] border border-[#A855F7]/45 font-mono-num text-xs text-white placeholder-[#A78BFA]/70 focus:outline-none focus:border-[#00F59B]"
          />
          <button
            type="submit"
            data-testid="api-key-preset-save-btn"
            className="shrink-0 px-4 py-2 rounded-lg bg-[#00F59B] hover:bg-[#10B981] text-[#04120a] font-mono-num text-xs font-bold cursor-pointer transition-colors"
          >
            Save Current Preset
          </button>
        </div>

        {formError && (
          <div
            role="alert"
            data-testid="api-key-preset-error"
            className="font-mono-num text-[11px] text-[#FCA5A5] font-semibold"
          >
            {formError}
          </div>
        )}
        {statusMessage && !formError && (
          <div
            role="status"
            data-testid="api-key-preset-status"
            className="font-mono-num text-[11px] text-[#00F59B] font-semibold flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{statusMessage}</span>
          </div>
        )}
      </form>

      {/* Saved Presets List */}
      {presets.length === 0 ? (
        <div
          data-testid="api-key-presets-empty"
          className="p-3 rounded-xl bg-[#080512]/70 border border-[#8B5CF6]/25 font-mono-num text-xs text-[#A78BFA] text-center"
        >
          No saved presets yet. Enter a name above to store your active environment metadata.
        </div>
      ) : (
        <div
          data-testid="api-key-presets-list"
          className="grid grid-cols-1 md:grid-cols-2 gap-2.5"
        >
          {presets.map((preset) => {
            const envMeta = ENV_BADGE_STYLES[preset.kalshiEnv] || ENV_BADGE_STYLES.demo;
            const matchesCurrent =
              preset.kalshiEnv === currentKalshiEnv &&
              preset.maskedKeyIdLabel === safeMaskedPreview &&
              (preset.referralCode || '') ===
                (sanitizeReferralCode(currentReferralCode) || '');
            const isActive = activePresetId
              ? activePresetId === preset.id
              : matchesCurrent;

            return (
              <div
                key={preset.id}
                data-testid={`api-key-preset-card-${preset.id}`}
                className={`p-3 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                  isActive
                    ? 'bg-[#1A1038]/90 border-[#00F59B]/60'
                    : 'bg-[#080512]/80 border-[#8B5CF6]/30 hover:border-[#A855F7]/60'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono-num text-xs font-bold text-white truncate">
                      {preset.name}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border font-mono-num text-[9px] font-bold tracking-wider ${envMeta.className}`}
                    >
                      {envMeta.label}
                    </span>
                    {isActive && (
                      <span className="px-1.5 py-0.5 rounded bg-[#00F59B]/15 text-[#00F59B] font-mono-num text-[9px] font-bold">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#C4B5FD] flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <span>Key ID: {preset.maskedKeyIdLabel}</span>
                    <span>Ref: {preset.referralCode || '—'}</span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={`api-key-preset-load-${preset.id}`}
                    aria-label={`Load preset "${preset.name}"`}
                    onClick={() => handleLoadPreset(preset)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#A855F7]/20 hover:bg-[#A855F7]/35 border border-[#A855F7]/60 text-[#E9D5FF] font-mono-num text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    data-testid={`api-key-preset-delete-${preset.id}`}
                    aria-label={`Delete preset "${preset.name}"`}
                    onClick={() => handleDeletePreset(preset)}
                    className="p-1.5 rounded-lg bg-[#1C102B] hover:bg-[#EF4444]/20 border border-[#8B5CF6]/30 hover:border-[#EF4444]/60 text-[#A78BFA] hover:text-[#FCA5A5] cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
