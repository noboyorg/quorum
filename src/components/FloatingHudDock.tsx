import React from 'react';
import {
  Activity,
  Scale,
  Terminal,
  Crosshair,
  Camera,
  EyeOff,
  Eye,
} from 'lucide-react';
import { LiquidGlass } from './LiquidGlass';

export type HudDockPanelId = 'council' | 'pnl' | 'logs' | 'trade' | 'tour';

export interface FloatingHudDockProps {
  activeDockPanels: Record<string, boolean>;
  onToggleDockPanel: (panelId: HudDockPanelId) => void;
  hideAllHud: boolean;
  onToggleHideAll: () => void;
}

const DOCK_ITEMS: {
  id: HudDockPanelId;
  label: string;
  emoji: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'council', label: 'Council Table', emoji: '⚖️', icon: Scale },
  { id: 'pnl', label: 'Session P&L', emoji: '📈', icon: Activity },
  { id: 'logs', label: 'Live Event Log', emoji: '📡', icon: Terminal },
  { id: 'trade', label: 'Quick Trade Ticket', emoji: '🎯', icon: Crosshair },
  { id: 'tour', label: 'Camera Tour', emoji: '🎥', icon: Camera },
];

export const FloatingHudDock: React.FC<FloatingHudDockProps> = () => {
  return null;
};

