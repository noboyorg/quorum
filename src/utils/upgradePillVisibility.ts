import type { SaaSUserRole } from '../simulation/saasEngine';

export interface UpgradePillVisibilityInput {
  effectiveRole: SaaSUserRole;
  serverAuthenticated: boolean;
}

/**
 * Determines whether the always-visible Upgrade pill button should render.
 * - Desk / Quant Elite (`lifetime`) users are already on the top institutional desk tier → hidden.
 * - Authenticated VM Owner / Admin (`owner` with `serverAuthenticated === true`) → hidden.
 * - All non-Desk tiers (`explorer`, `pro`, `autopilot`) and unauthenticated preview/guest sessions → visible.
 */
export function shouldShowUpgradePill({
  effectiveRole,
  serverAuthenticated,
}: UpgradePillVisibilityInput): boolean {
  if (effectiveRole === 'lifetime') {
    return false;
  }
  if (effectiveRole === 'owner' && serverAuthenticated) {
    return false;
  }
  return true;
}

export function getUpgradePillTooltip(effectiveRole: SaaSUserRole): string {
  switch (effectiveRole) {
    case 'explorer':
      return 'Explorer plan · Upgrade for real-time feeds, Autopilot execution & Desk access';
    case 'pro':
      return 'Council Pro plan · Upgrade to Autopilot or Quant Elite Desk';
    case 'autopilot':
      return 'Autopilot plan · Upgrade to Quant Elite Desk for priority execution & scripts';
    default:
      return 'Open Plans & Upgrade (Council Pro, Autopilot, Quant Elite Desk)';
  }
}

export interface SidebarScrollMetrics {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
  thresholdPx?: number;
}

/**
 * Returns true when the sidebar nav scroll viewport has overflow content below
 * the current scroll edge, so the bottom gradient fade mask softens items
 * instead of hard-clipping them.
 */
export function shouldShowSidebarBottomFade({
  scrollTop,
  clientHeight,
  scrollHeight,
  thresholdPx = 4,
}: SidebarScrollMetrics): boolean {
  if (
    !Number.isFinite(scrollTop) ||
    !Number.isFinite(clientHeight) ||
    !Number.isFinite(scrollHeight)
  ) {
    return false;
  }
  if (clientHeight <= 0 || scrollHeight <= 0) {
    return false;
  }
  const remainingPx = scrollHeight - (scrollTop + clientHeight);
  return remainingPx > thresholdPx;
}
