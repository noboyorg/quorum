import { AnimatePresence, motion } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import { resolveCouncilVolumeIconTransitionMotion } from '../utils/councilPersonaSlaPulse';

interface CouncilAnimatedVolumeIconProps {
  isMuted: boolean;
  prefersReducedMotion?: boolean;
  testId?: string;
  sizeClassName?: string;
  activeIconClassName?: string;
  mutedIconClassName?: string;
}

/**
 * Smoothly crossfades and counter-rotates between Volume2 and VolumeX on an
 * overlapping stage so toggling audio state never flashes blank and always
 * animates with crisp spring rotation + opacity easing.
 */
export function CouncilAnimatedVolumeIcon({
  isMuted,
  prefersReducedMotion = false,
  testId,
  sizeClassName = 'w-2.5 h-2.5',
  activeIconClassName = 'w-2.5 h-2.5 shrink-0',
  mutedIconClassName = 'w-2.5 h-2.5 shrink-0',
}: CouncilAnimatedVolumeIconProps) {
  const spec = resolveCouncilVolumeIconTransitionMotion({
    isMuted,
    prefersReducedMotion,
  });

  return (
    <span
      data-testid={testId}
      data-volume-icon-state={isMuted ? 'muted' : 'active'}
      data-volume-icon-animated={String(spec.isAnimated)}
      data-volume-icon-enter-rotate={spec.enterRotateDeg}
      data-volume-icon-exit-rotate={spec.exitRotateDeg}
      data-volume-icon-fade-sec={spec.fadeDurationSec}
      className={`relative z-10 inline-flex items-center justify-center shrink-0 ${sizeClassName}`}
    >
      <AnimatePresence mode={spec.presenceMode} initial={false}>
        <motion.span
          key={spec.iconKey}
          data-volume-glyph={isMuted ? 'VolumeX' : 'Volume2'}
          initial={spec.initial}
          animate={spec.animate}
          exit={spec.exit}
          transition={spec.transition}
          className="absolute inset-0 inline-flex items-center justify-center origin-center will-change-transform"
        >
          {isMuted ? (
            <VolumeX className={mutedIconClassName} aria-hidden="true" />
          ) : (
            <Volume2 className={activeIconClassName} aria-hidden="true" />
          )}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
