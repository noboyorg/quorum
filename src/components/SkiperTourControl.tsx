import React from 'react';
import { motion } from 'framer-motion';
import { HubMode } from '../simulation/engine';
import { LiquidGlass } from './LiquidGlass';

export interface SkiperTourStation {
  id: string;
  label: string;
  calloutTitle: string;
  calloutTelemetry: string;
}

export const SPACESHIP_TOUR_STATIONS: SkiperTourStation[] = [
  {
    id: 'bridge',
    label: '• Bridge (Capt. Moggy)',
    calloutTitle: 'CAPT. MOGGY · SPACESHIP BRIDGE',
    calloutTelemetry: 'KXBTC15M YES @ 52¢ · Net Edge +4.4¢ · Hull Laser Armed',
  },
  {
    id: 'research',
    label: '• Research Lab',
    calloutTitle: 'RESEARCH LAB · VOLATILITY SCAN',
    calloutTelemetry: 'KXETH15M YES @ 48¢ · Realized 15m RV 38.2% · Spread 2¢',
  },
  {
    id: 'forge',
    label: '• Strategy Forge',
    calloutTitle: 'STRATEGY FORGE · ASYMMETRIC BAND',
    calloutTelemetry: 'KXSOL15M YES @ 44¢ · 25¢–68¢ Band Verified · Kelly 1x',
  },
  {
    id: 'desk',
    label: '• Trading Desk (Laser)',
    calloutTitle: 'TRADING DESK · CANNON EXECUTION',
    calloutTelemetry: 'KXDOGE15M YES @ 39¢ · Top-5 Imbalance 0.42 · Maker Resting',
  },
  {
    id: 'optimizer',
    label: '• Optimizer & Backtest',
    calloutTitle: 'OPTIMIZER & BACKTEST · BRIER 0.184',
    calloutTelemetry: 'KXXRP15M YES @ 55¢ · 82¢ Auto Take-Profit Armed',
  },
  {
    id: 'vault',
    label: '• Win/Loss Vault',
    calloutTitle: 'SETTLED JOURNAL VAULT · $0.50 FLOOR',
    calloutTelemetry: 'Live Settled Journal Ledger · Realized P&L & Floor Guard',
  },
];

export const COUNCIL_TOUR_STATIONS: SkiperTourStation[] = [
  {
    id: 'courtroom',
    label: '• Full Courtroom',
    calloutTitle: 'THE COUNCIL · 6-INSTINCT QUORUM',
    calloutTelemetry: 'Weighted Quorum 4.5 / 6.5 · KXBTC15M YES @ 52¢ APPROVED',
  },
  {
    id: 'moggy',
    label: '• Chair Moggy',
    calloutTitle: 'CHAIR MOGGY · OVERLORD GAVEL',
    calloutTelemetry: 'Core Trio (QUANT + PANIC + RISK) aligned · Verdict: APPROVED.',
  },
  {
    id: 'quant',
    label: '• The Quant (57.7%)',
    calloutTitle: 'THE QUANT · 57.7% SETTLED ACCURACY (1.5x)',
    calloutTelemetry: '> net edge +4.4¢ after 2¢ fee on KXBTC15M. BUY ▮',
  },
  {
    id: 'panic',
    label: '• Panic (56.9%)',
    calloutTitle: 'PANIC · 56.9% SETTLED ACCURACY (1.5x)',
    calloutTelemetry: 'KXBTC15M spread 2¢ (< 3¢ cap) · Window timer safe.',
  },
  {
    id: 'risk',
    label: '• Risk (56.0%)',
    calloutTitle: 'RISK · 56.0% SETTLED ACCURACY (1.5x)',
    calloutTelemetry: 'Floor $0.50 safe ($2.01 equity) · 15m cooldown clear.',
  },
  {
    id: 'board',
    label: '• Who Called It? Board',
    calloutTitle: 'WHO CALLED IT? · SETTLED LEADERBOARD',
    calloutTelemetry: 'QUANT 57.7% · PANIC 56.9% · RISK 56.0% · DOUBT 50.7%',
  },
];

export interface SkiperTourControlProps {
  hubMode: HubMode;
  activeStationId: string;
  onSelectStation: (station: SkiperTourStation) => void;
}

export const SkiperTourControl: React.FC<SkiperTourControlProps> = ({
  hubMode,
  activeStationId,
  onSelectStation,
}) => {
  const stations =
    hubMode === 'council' ? COUNCIL_TOUR_STATIONS : SPACESHIP_TOUR_STATIONS;
  const activeStation =
    stations.find((s) => s.id === activeStationId) || stations[0];

  return (
    <div
      data-testid="skiper-tour-control"
      className="w-full flex flex-col gap-2 select-none pointer-events-auto shrink-0"
    >
      <LiquidGlass
        className="p-2 rounded-2xl"
        contentClassName="space-y-1"
      >
        <div className="px-2 py-1 text-[10px] font-mono-num font-semibold text-[#E2E8F0] uppercase tracking-wide">
          {hubMode === 'council' ? 'Council Stations' : 'Spaceship Stations'}
        </div>
        {stations.map((st) => {
          const active = st.id === activeStation.id;
          return (
            <button
              key={st.id}
              type="button"
              data-testid={`skiper-tour-pill-${st.id}`}
              onClick={() => onSelectStation(st)}
              className={`relative w-full text-left px-2.5 py-1.5 rounded-xl font-mono-num text-[11px] transition-colors cursor-pointer ${
                active ? 'text-[#04120a] font-bold' : 'text-[#E2E8F0] hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="skiper-tour-active-pill"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-[#10B981]"
                />
              )}
              <span className="relative z-10 truncate block">{st.label}</span>
            </button>
          );
        })}
      </LiquidGlass>

      {/* Solid Callout Card (Rule 3: No stacked glass on glass) */}
      <div
        data-testid="skiper-tour-station-callout"
        className="p-3 rounded-xl bg-[#141413] border border-[#242422] font-mono-num text-[11px] shadow-xl space-y-1"
      >
        <div className="text-[10px] font-bold text-[#10B981] truncate">
          {activeStation.calloutTitle}
        </div>
        <div className="text-[#F5F5F3] leading-snug">
          {activeStation.calloutTelemetry}
        </div>
      </div>
    </div>
  );
};
