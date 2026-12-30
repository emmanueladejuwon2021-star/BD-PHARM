import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { SEASON_COPY } from '../utils/seasonalTheme';

const PARTICLES = Array.from({ length: 18 }, (_, i) => {
  const left = ((i * 37 + 11) % 94) + 3;
  const size = i % 3 === 0 ? 5.5 : i % 2 === 0 ? 4 : 3;
  const duration = 12 + ((i * 5) % 10);
  const delay = -((i * 2.3) % 16);
  const sway = (i % 2 === 0 ? 1 : -1) * (10 + ((i * 7) % 18));
  const opacity = 0.28 + ((i * 11) % 38) / 100;
  return { id: i, left, size, duration, delay, sway, opacity };
});

export function SeasonalBackdrop({ season }) {
  if (season !== 'christmas' && season !== 'newyear') return null;
  const cls = season === 'christmas' ? 'season-flake' : 'season-sparkle';
  return (
    <>
      <div className={`season-top-ribbon ${season}`} aria-hidden="true" />
      <div className="season-particles" aria-hidden="true">
        {PARTICLES.map((p) => (
          <span
            key={p.id}
            className={cls}
            style={{
              left: `${p.left}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              '--flake-sway': `${p.sway}px`,
              '--flake-opacity': p.opacity
            }}
          />
        ))}
      </div>
    </>
  );
}

export function SeasonalLogoAccent({ season }) {
  if (season === 'christmas') {
    return (
      <svg
        className="season-logo-accent"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path d="M12 2L14.2 8.2L20.5 8.5L15.6 12.6L17.3 19L12 15.3L6.7 19L8.4 12.6L3.5 8.5L9.8 8.2L12 2Z" fill="#e5c675" />
      </svg>
    );
  }
  if (season === 'newyear') {
    return (
      <svg
        className="season-logo-accent"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path d="M12 1.5L14.4 9.6L22.5 12L14.4 14.4L12 22.5L9.6 14.4L1.5 12L9.6 9.6L12 1.5Z" fill="#f5e1a4" />
      </svg>
    );
  }
  return null;
}

export function SeasonalBanner({ season }) {
  const storageKey = `bdpharm_season_dismissed_${season}`;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });

  const copy = useMemo(() => SEASON_COPY[season] || null, [season]);
  if (!copy || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(storageKey, '1');
    } catch {}
  };

  return (
    <div
      className={`season-banner ${season}`}
      role="status"
      aria-label={copy.title}
      data-testid={`seasonal-banner-${season}`}
    >
      <div className="season-banner-left">
        <div className="season-emblem" aria-hidden="true">
          {season === 'christmas' ? (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07" />
              <circle cx="12" cy="12" r="2.2" fill="currentColor" />
            </svg>
          ) : (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L14.3 9.7L22 12L14.3 14.3L12 22L9.7 14.3L2 12L9.7 9.7L12 2Z" fill="currentColor" />
            </svg>
          )}
        </div>
        <div className="season-banner-text">
          <span className="season-banner-eyebrow">{copy.badge}</span>
          <strong className="season-banner-title">{copy.title}</strong>
          <span className="season-banner-sub">{copy.subtitle}</span>
        </div>
      </div>
      <button
        type="button"
        className="season-banner-close"
        onClick={handleDismiss}
        aria-label="Dismiss seasonal greeting"
      >
        <X size={14} />
      </button>
    </div>
  );
}
