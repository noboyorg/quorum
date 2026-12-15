import React, { useState } from 'react';
import { Check, Plus, User, X } from 'lucide-react';
import { KryptAppConfig, SimulationState } from '../../simulation/engine';

interface ProfilesViewProps {
  config: KryptAppConfig;
  onUpdateConfig: (updater: (prev: KryptAppConfig) => KryptAppConfig) => void;
  onUpdateSimState: (updater: (prev: SimulationState) => SimulationState) => void;
}

interface RiskProfilePreset {
  id: string;
  badge: string;
  name: string;
  description: string;
  maxOpenPositions: number;
  fixedOrderQty: number;
  minClaimedEdgeCents: number;
  dailyStopLossUsd: number;
}

const INITIAL_PROFILES: RiskProfilePreset[] = [
  {
    id: 'quorum-v3.4',
    badge: '🟣 QUORUM Core v3.4',
    name: 'QUORUM Quant v3.4 — Production',
    description:
      'Balanced 15m crypto late-favorite & whale copy profile with 4-of-6 Council quorum.',
    maxOpenPositions: 25,
    fixedOrderQty: 15,
    minClaimedEdgeCents: 3.5,
    dailyStopLossUsd: 50.0,
  },
  {
    id: 'cap-pres',
    badge: '🛡️ Capital Preservation',
    name: 'Capital Preservation Guard',
    description:
      'Tight drawdown caps, higher +6.5¢ minimum edge threshold, and 2.5x RISK instinct weight.',
    maxOpenPositions: 8,
    fixedOrderQty: 5,
    minClaimedEdgeCents: 6.5,
    dailyStopLossUsd: 20.0,
  },
  {
    id: 'hf-scalper',
    badge: '⚡ High-Frequency Scalper',
    name: 'High-Frequency Orderbook Scalper',
    description:
      'Captures rapid +2.0¢ micro-edges across all 5 rolling 15m crypto tickers with fast turnover.',
    maxOpenPositions: 40,
    fixedOrderQty: 25,
    minClaimedEdgeCents: 2.0,
    dailyStopLossUsd: 120.0,
  },
  {
    id: 'whale-conv',
    badge: '🐋 Whale Conviction Only',
    name: 'Whale Conviction Only',
    description:
      'Executes exclusively when institutional sweeps >= $5,000 align with THE QUANT.',
    maxOpenPositions: 12,
    fixedOrderQty: 30,
    minClaimedEdgeCents: 5.0,
    dailyStopLossUsd: 75.0,
  },
];

export const ProfilesView: React.FC<ProfilesViewProps> = ({
  config,
  onUpdateConfig,
  onUpdateSimState,
}) => {
  const [profiles, setProfiles] = useState<RiskProfilePreset[]>(INITIAL_PROFILES);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMaxPos, setNewMaxPos] = useState(20);
  const [newMinEdge, setNewMinEdge] = useState(4.0);

  const handleActivateProfile = (prof: RiskProfilePreset) => {
    onUpdateConfig((prev) => ({
      ...prev,
      activeProfileId: prof.id,
      maxOpenPositions: prof.maxOpenPositions,
      fixedOrderQty: prof.fixedOrderQty,
      minClaimedEdgeCents: prof.minClaimedEdgeCents,
      dailyStopLossUsd: prof.dailyStopLossUsd,
    }));
    onUpdateSimState((prev) => ({
      ...prev,
      maxPositions: prof.maxOpenPositions,
    }));
  };

  const handleCreateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const safeName = newName.trim().slice(0, 64);
    if (!safeName) return;
    const safeMaxPos = Math.max(1, Math.min(100, Math.round(Number(newMaxPos) || 20)));
    const safeMinEdge = Math.max(0.5, Math.min(20, Number(newMinEdge) || 3.0));
    const created: RiskProfilePreset = {
      id: `custom-${Date.now()}`,
      badge: `✨ ${safeName}`,
      name: safeName,
      description: 'Custom operator risk profile with tailored position & edge guardrails.',
      maxOpenPositions: safeMaxPos,
      fixedOrderQty: 12,
      minClaimedEdgeCents: safeMinEdge,
      dailyStopLossUsd: 45,
    };
    setProfiles((prev) => [...prev, created]);
    handleActivateProfile(created);
    setNewName('');
    setShowNewModal(false);
  };

  return (
    <section
      aria-label="Engine Risk Presets and Profile Switcher"
      data-testid="profiles-view"
      className="h-full w-full overflow-y-auto p-4 md:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <User className="w-5 h-5 text-[#A855F7]" />
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Profiles · Engine Risk Presets
            </h1>
            <p className="text-xs text-[#A78BFA]">
              Switch global risk limits, position caps, and Council instinct weights in one click.
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="new-profile-modal-btn"
          onClick={() => setShowNewModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#A855F7]/25 border border-[#A855F7] text-white hover:bg-[#A855F7]/40 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Profile</span>
        </button>
      </div>

      {/* 4 Selectable Profile Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {profiles.map((prof) => {
          const isActive = config.activeProfileId === prof.id;
          return (
            <div
              key={prof.id}
              data-testid={`profile-card-${prof.id}`}
              className={`krypt-card p-4 flex flex-col justify-between space-y-3 ${
                isActive ? 'border-[#00F59B] shadow-[0_0_20px_rgba(0,245,155,0.2)]' : ''
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-md bg-[#A855F7]/20 border border-[#A855F7]/40 text-white">
                    {prof.badge}
                  </span>
                  {isActive && (
                    <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-[#00F59B]">
                      <Check className="w-3.5 h-3.5" />
                      <span>ACTIVE PROFILE</span>
                    </span>
                  )}
                </div>

                <h2 className="text-sm font-bold text-white">{prof.name}</h2>
                <p className="text-xs text-[#A78BFA] leading-relaxed">{prof.description}</p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 font-mono-num text-xs">
                  <div className="p-2 rounded-lg bg-[#120926]/80 border border-[#8B5CF6]/20">
                    <span className="text-[10px] leading-tight text-[#6D5B97] block">MAX POSITIONS</span>
                    <strong className="text-white">{prof.maxOpenPositions}</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#120926]/80 border border-[#8B5CF6]/20">
                    <span className="text-[10px] leading-tight text-[#6D5B97] block">ORDER QTY</span>
                    <strong className="text-white">{prof.fixedOrderQty}x</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#120926]/80 border border-[#8B5CF6]/20">
                    <span className="text-[10px] leading-tight text-[#6D5B97] block">MIN EDGE</span>
                    <strong className="text-[#00F59B]">+{prof.minClaimedEdgeCents}¢</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#120926]/80 border border-[#8B5CF6]/20">
                    <span className="text-[10px] leading-tight text-[#6D5B97] block">DAILY STOP</span>
                    <strong className="text-[#FF3B5C]">-${prof.dailyStopLossUsd}</strong>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleActivateProfile(prof)}
                className={`w-full py-2 rounded-xl font-mono-num text-xs font-bold border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                    : 'bg-[#150c2c] border-[#A855F7]/40 text-white hover:border-[#A855F7]'
                }`}
              >
                {isActive ? '✔ Active Profile' : 'Activate Profile'}
              </button>
            </div>
          );
        })}
      </div>

      {/* New Profile Modal */}
      {showNewModal && (
        <div
          role="dialog"
          aria-label="Create New Risk Profile"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <div className="krypt-card w-full max-w-md p-5 bg-[#0C071A] border-[#A855F7] space-y-4">
            <div className="flex items-center justify-between">
              <strong className="text-sm font-bold text-white uppercase tracking-wide">
                Create Custom Risk Profile
              </strong>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowNewModal(false)}
                className="p-1 text-[#A78BFA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProfile} className="space-y-3 text-xs">
              <div>
                <label className="text-[#A78BFA] block mb-1">Profile Name</label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  aria-label="Profile Name"
                  data-testid="new-profile-name-input"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value.slice(0, 64))}
                  placeholder="e.g., Late-Night SOL Sniper"
                  className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#A855F7]/45 text-white"
                />
              </div>

              <div>
                <label className="text-[#A78BFA] block mb-1">Max Open Positions</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={newMaxPos}
                  onChange={(e) =>
                    setNewMaxPos(
                      Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 20)))
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#A855F7]/45 font-mono-num text-white"
                />
              </div>

              <div>
                <label className="text-[#A78BFA] block mb-1">Min Claimed Edge (¢)</label>
                <input
                  type="number"
                  step={0.5}
                  min={0.5}
                  max={20}
                  value={newMinEdge}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    setNewMinEdge(
                      Number.isFinite(parsed) ? Math.max(0.5, Math.min(20, parsed)) : 3.0
                    );
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#A855F7]/45 font-mono-num text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-3.5 py-2 rounded-lg bg-[#150c2c] border border-[#8B5CF6]/30 text-[#A78BFA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg font-bold bg-[#00F59B]/20 border border-[#00F59B] text-[#00F59B] cursor-pointer"
                >
                  Save & Activate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
