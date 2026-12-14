import React from 'react';

/**
 * Mount <LiquidGlassSvgFilter /> once at the root of App.tsx
 * to enable real optical edge refraction across all floating bars & buttons.
 */
export const LiquidGlassSvgFilter: React.FC = () => (
  <svg
    aria-hidden="true"
    data-testid="apple-liquid-glass-svg-filter"
    className="pointer-events-none fixed w-0 h-0 opacity-0"
  >
    <defs>
      <filter id="apple-liquid-glass" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.015"
          numOctaves="2"
          result="noise"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="noise"
          scale="4"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
      <filter
        id="apple-liquid-glass-refraction"
        x="-10%"
        y="-10%"
        width="120%"
        height="120%"
      >
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.015"
          numOctaves="2"
          result="noise"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="noise"
          scale="4"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </defs>
  </svg>
);

export interface LiquidGlassProps {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  as?: 'div' | 'nav' | 'button';
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  title?: string;
  dataTestId?: string;
  role?: string;
  ariaPressed?: boolean;
  style?: React.CSSProperties;
}

/**
 * Use ONLY on floating bars, floating action buttons, and floating menus.
 * NEVER wrap main content cards or nest <LiquidGlass> inside <LiquidGlass>.
 */
export const LiquidGlass: React.FC<LiquidGlassProps> = ({
  children,
  className = '',
  contentClassName = '',
  as: Component = 'div',
  onClick,
  title,
  dataTestId,
  role,
  ariaPressed,
  style,
}) => {
  return (
    <Component
      data-testid={dataTestId}
      data-liquid-glass="true"
      role={role}
      aria-pressed={ariaPressed}
      type={Component === 'button' ? 'button' : undefined}
      onClick={onClick as any}
      title={title}
      style={{
        backdropFilter: 'url(#apple-liquid-glass) blur(10px) saturate(190%)',
        WebkitBackdropFilter: 'blur(10px) saturate(190%)',
        background:
          'linear-gradient(135deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 55%, rgba(255, 255, 255, 0.10) 100%)',
        boxShadow:
          'inset 0 1px 0.5px 0 rgba(255, 255, 255, 0.42), inset 0 -1px 0.5px 0 rgba(255, 255, 255, 0.12), 0 12px 28px -6px rgba(0, 0, 0, 0.5)',
        border: '1px solid rgba(255, 255, 255, 0.22)',
        ...style,
      }}
      className={`liquid-glass relative overflow-hidden select-none transition-all duration-200 ${className}`}
    >
      {/* Subtle top-edge optical specular sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/55 to-transparent"
      />
      <div className={`relative z-10 ${contentClassName}`}>{children}</div>
    </Component>
  );
};
