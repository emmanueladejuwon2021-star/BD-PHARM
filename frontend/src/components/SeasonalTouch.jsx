import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { NEW_YEAR_START_MS, SEASON_COPY } from '../utils/seasonalTheme';

const DOTS = Array.from({ length: 16 }, (_, i) => ({
  id: i,
  left: ((i * 37 + 7) % 94) + 3,
  size: i % 3 === 0 ? 5 : i % 2 === 0 ? 4 : 3,
  duration: 14 + ((i * 5) % 10),
  delay: -((i * 2.4) % 18),
  sway: (i % 2 === 0 ? 1 : -1) * (10 + ((i * 6) % 18)),
  opacity: 0.38 + ((i * 9) % 34) / 100
}));

export function SeasonalBackdrop({ season }) {
  if (season !== 'christmas' && season !== 'newyear') return null;
  const cls = season === 'christmas' ? 'season-dot-flake' : 'season-dot-spark';
  return (
    <>
      <div className={`season-top-band ${season}`} aria-hidden="true" />
      <div className="season-snow-layer" aria-hidden="true">
        {DOTS.map((p) => (
          <span
            key={p.id}
            className={cls}
            style={{
              left: `${p.left}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              '--p-sway': `${p.sway}px`,
              '--p-op': p.opacity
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
        className="season-logo-mark"
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3L17.5 11H14.5L19 18H5L9.5 11H6.5L12 3Z" />
        <path d="M12 18V21" />
      </svg>
    );
  }
  if (season === 'newyear') {
    return (
      <svg
        className="season-logo-mark"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 2L14 9.5L21.5 12L14 14.5L12 22L10 14.5L2.5 12L10 9.5L12 2Z" />
      </svg>
    );
  }
  return null;
}

function getCountdownParts(targetMs) {
  const diff = Math.max(0, targetMs - Date.now());
  return {
    days: String(Math.floor(diff / 86_400_000)).padStart(2, '0'),
    hours: String(Math.floor((diff % 86_400_000) / 3_600_000)).padStart(2, '0'),
    mins: String(Math.floor((diff % 3_600_000) / 60_000)).padStart(2, '0'),
    secs: String(Math.floor((diff % 60_000) / 1000)).padStart(2, '0')
  };
}

export function SeasonalBanner({ season }) {
  const storageKey = `bdpharm_season_dismissed_v4_${season}`;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });
  const [countdown, setCountdown] = useState(() =>
    season === 'christmas' ? getCountdownParts(NEW_YEAR_START_MS) : null
  );

  useEffect(() => {
    if (season !== 'christmas') return undefined;
    setCountdown(getCountdownParts(NEW_YEAR_START_MS));
    const timer = window.setInterval(() => {
      setCountdown(getCountdownParts(NEW_YEAR_START_MS));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [season]);

  const copy = useMemo(() => SEASON_COPY[season] || null, [season]);
  if (!copy || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(storageKey, '1');
    } catch {}
  };

  return (
    <section
      className={`season-hero ${season}`}
      role="status"
      aria-label={copy.title}
      data-testid={`seasonal-banner-${season}`}
    >
      <div className="season-hero-left">
        <div className="season-hero-mark" aria-hidden="true">
          {season === 'christmas' ? (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2.5L17.5 10.5H14.2L19.5 18H4.5L9.8 10.5H6.5L12 2.5Z" />
              <path d="M12 18V21.5" />
            </svg>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
            </svg>
          )}
        </div>

        <div className="season-hero-text">
          <span className="season-hero-eyebrow">{copy.badge}</span>
          <h2 className="season-hero-title">{copy.title}</h2>
          <span className="season-hero-sub">{copy.subtitle}</span>
        </div>
      </div>

      {season === 'christmas' && countdown && (
        <div className="season-hero-countdown" aria-label="Countdown to New Year 2027">
          <div className="season-cd-unit">
            <span className="season-cd-val">{countdown.days}</span>
            <span className="season-cd-lbl">Days</span>
          </div>
          <span className="season-cd-sep" aria-hidden="true" />
          <div className="season-cd-unit">
            <span className="season-cd-val">{countdown.hours}</span>
            <span className="season-cd-lbl">Hrs</span>
          </div>
          <span className="season-cd-sep" aria-hidden="true" />
          <div className="season-cd-unit">
            <span className="season-cd-val">{countdown.mins}</span>
            <span className="season-cd-lbl">Min</span>
          </div>
          <span className="season-cd-sep" aria-hidden="true" />
          <div className="season-cd-unit">
            <span className="season-cd-val">{countdown.secs}</span>
            <span className="season-cd-lbl">Sec</span>
          </div>
        </div>
      )}

      <button
        type="button"
        className="season-hero-close"
        onClick={handleDismiss}
        aria-label="Dismiss seasonal greeting"
      >
        <X size={13} />
      </button>
    </section>
  );
}
