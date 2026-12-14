import type { SaaSUserRole } from '../simulation/saasEngine';

export interface UpgradePillMetadata {
  visible: boolean;
  label: string;
  ariaLabel: string;
  tooltip: string;
  targetPlan: Exclude<SaaSUserRole, 'owner'>;
}

export interface SidebarScrollFadeMetrics {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
  thresholdPx?: number;
}

/**
 * Returns true when the effective user role already has institutional Desk-level
 * access (`lifetime` = Quant Elite Desk, or future canonical `desk` alias).
 */
export function isDeskTier(role: SaaSUserRole | string | null | undefined): boolean {
  if (typeof role !== 'string') return false;
  const normalized = role.trim().toLowerCase();
  return normalized === 'lifetime' || normalized === 'desk';
}

/**
 * Shows the always-visible Upgrade pill CTA for all non-Desk users.
 */
export function shouldShowUpgradeCta(
  effectiveRole: SaaSUserRole | string | null | undefined
): boolean {
  return !isDeskTier(effectiveRole);
}

/**
 * Maps the user's current role to the most relevant next subscription tier
 * to highlight when opening the Plans & Upgrade modal.
 */
export function resolveUpgradeTargetPlan(
  effectiveRole: SaaSUserRole | string | null | undefined
): Exclude<SaaSUserRole, 'owner'> {
  const normalized = typeof effectiveRole === 'string' ? effectiveRole.trim().toLowerCase() : '';
  if (normalized === 'explorer' || normalized === 'free') return 'pro';
  if (normalized === 'pro') return 'autopilot';
  if (normalized === 'autopilot' || normalized === 'quant') return 'lifetime';
  return 'autopilot';
}

export function getUpgradePillMetadata(
  effectiveRole: SaaSUserRole | string | null | undefined
): UpgradePillMetadata {
  const visible = shouldShowUpgradeCta(effectiveRole);
  const targetPlan = resolveUpgradeTargetPlan(effectiveRole);
  const nextLabel =
    targetPlan === 'pro'
      ? 'Pro'
      : targetPlan === 'lifetime'
        ? 'Desk'
        : 'Quant';

  return {
    visible,
    label: 'Upgrade',
    ariaLabel: `Upgrade plan — view subscription tiers (${nextLabel} recommended)`,
    tooltip: `Open Plans & Upgrade modal (${nextLabel} recommended)`,
    targetPlan,
  };
}

/**
 * Pure helper determining whether the scrollable left sidebar navigation has
 * overflowing items below the current scroll fold and should show the bottom fade mask.
 */
export function shouldShowSidebarBottomFade(metrics: SidebarScrollFadeMetrics): boolean {
  const { scrollTop, clientHeight, scrollHeight, thresholdPx = 4 } = metrics;
  if (
    !Number.isFinite(scrollTop) ||
    !Number.isFinite(clientHeight) ||
    !Number.isFinite(scrollHeight)
  ) {
    return false;
  }
  if (clientHeight <= 0 || scrollHeight <= clientHeight) {
    return false;
  }
  const remainingBelow = scrollHeight - clientHeight - Math.max(0, scrollTop);
  return remainingBelow > thresholdPx;
}
