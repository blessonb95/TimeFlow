import React from 'react';

interface BrandLockupProps {
  variant?: 'sidebar' | 'auth';
  className?: string;
}

/**
 * Crisp SVG + typographic TimeFlow lockup where the icon height matches the
 * "TimeFlow" + tagline stack instead of dwarfing the wordmark.
 */
export const BrandLockup: React.FC<BrandLockupProps> = ({
  variant = 'sidebar',
  className = '',
}) => (
  <span className={`brand-lockup brand-lockup--${variant}${className ? ` ${className}` : ''}`}>
    <img
      src={`${import.meta.env.BASE_URL}logo-only.svg`}
      alt=""
      aria-hidden="true"
      className="brand-lockup__icon"
    />
    <span className="brand-lockup__text">
      <span className="brand-lockup__name">
        Time<span className="brand-lockup__name-accent">Flow</span>
      </span>
      <span className="brand-lockup__tagline">Track Time. Move Work Forward.</span>
    </span>
  </span>
);
