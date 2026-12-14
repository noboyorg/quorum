import React from 'react';
import {
  ExperienceMode,
  SimulationState,
} from '../simulation/engine';

export interface DynamicIslandEventPayload {
  kind: 'fill' | 'whale' | 'verdict' | 'error';
  text: string;
  ticker?: string;
  side?: 'YES' | 'NO';
  priceCents?: number;
  count?: number;
}

export interface DynamicIslandProps {
  simState: SimulationState;
  experienceMode: ExperienceMode;
  onChangeExperienceMode: (mode: ExperienceMode) => void;
  livePollingEnabled?: boolean;
  onToggleLivePolling?: () => void;
  onOpenControlCenter: () => void;
  onQuickCopyWhale?: (ticker: string, side: 'YES' | 'NO', priceCents: number) => void;
}

export const DynamicIsland: React.FC<DynamicIslandProps> = () => {
  return null;
};

