/**
 * Pure responsive, TV D-Pad, ultrawide container, and low-power WebGL fallback helpers.
 */

export function resolveWorkspaceMaxWidthClass(activeView: string): string {
  if (activeView === 'Multi-Monitor') {
    return 'max-w-[2400px] mx-auto';
  }
  return 'max-w-[1840px] mx-auto';
}

export function shouldUseLowPowerHeroFallback(params: {
  prefersReducedMotion: boolean;
  webglSupported: boolean;
  webglFailed?: boolean;
}): boolean {
  return Boolean(
    params.prefersReducedMotion || !params.webglSupported || params.webglFailed
  );
}

export function detectWebGlSupport(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: true }) ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (!gl) return false;
    const ext = (gl as WebGLRenderingContext).getExtension?.('WEBGL_lose_context');
    ext?.loseContext?.();
    return true;
  } catch {
    return false;
  }
}

export function getNextDpadFocusIndex(
  currentIndex: number,
  total: number,
  direction: 'next' | 'prev'
): number {
  if (total <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= total) {
    return direction === 'next' ? 0 : total - 1;
  }
  return direction === 'next'
    ? (currentIndex + 1) % total
    : (currentIndex - 1 + total) % total;
}

export function moveFocusWithinContainer(
  container: HTMLElement | null,
  activeElement: Element | null,
  direction: 'next' | 'prev',
  selector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
): boolean {
  if (!container) return false;
  const focusables = Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => el.offsetParent !== null && !el.hasAttribute('aria-hidden')
  );
  if (focusables.length === 0) return false;
  const currentIdx = activeElement
    ? focusables.indexOf(activeElement as HTMLElement)
    : -1;
  const nextIdx = getNextDpadFocusIndex(currentIdx, focusables.length, direction);
  if (nextIdx < 0) return false;
  focusables[nextIdx]?.focus();
  return true;
}
