import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { NEW_YEAR_START_MS, SEASON_COPY } from '../utils/seasonalTheme';

const PARTICLES = Array.from({ length: 30 }, (_, i) => {
  const left = ((i * 31 + 5) % 95) + 2;
  const size = i % 4 === 0 ? 18 : i % 3 === 0 ? 14 : i % 2 === 0 ? 11 : 8;
  const duration = 9 + ((i * 5) % 11);
  const delay = -((i * 2.1) % 18);
  const sway = (i % 2 === 0 ? 1 : -1) * (14 + ((i * 7) % 24));
  const opacity = 0.48 + ((i * 13) % 44) / 100;
  const glyphXmas = i % 3 === 0 ? '❄' : i % 3 === 1 ? '❅' : '•';
  const glyphNY = i % 3 === 0 ? '✦' : i % 3 === 1 ? '✧' : '•';
  return { id: i, left, size, duration, delay, sway, opacity, glyphXmas, glyphNY };
});

const GARLAND_BULBS_XMAS = ['gold', 'ruby', 'emerald', 'gold', 'ruby', 'emerald', 'gold', 'ruby', 'emerald', 'gold', 'ruby', 'emerald', 'gold', 'ruby', 'emerald', 'gold'];
const GARLAND_BULBS_NY = ['gold', 'pearl', 'gold', 'pearl', 'gold', 'pearl', 'gold', 'pearl', 'gold', 'pearl', 'gold', 'pearl', 'gold', 'pearl', 'gold', 'pearl'];

export function SeasonalBackdrop({ season }) {
  if (season !== 'christmas' && season !== 'newyear') return null;
  const isXmas = season === 'christmas';
  const cls = isXmas ? 'season-flake' : 'season-sparkle';
  const bulbs = isXmas ? GARLAND_BULBS_XMAS : GARLAND_BULBS_NY;

  return (
    <>
      <div className={`season-top-ribbon ${season}`} aria-hidden="true" />

      {/* Hanging twinkling fairy lights beneath the header */}
      <div className="season-garland" aria-hidden="true">
        <svg className="season-garland-wire" viewBox="0 0 1200 18" preserveAspectRatio="none">
          <path
            d="M0 2 Q 75 16 150 2 T 300 2 T 450 2 T 600 2 T 750 2 T 900 2 T 1050 2 T 1200 2"
            stroke="rgba(42, 32, 18, 0.72)"
            strokeWidth="1.8"
            fill="none"
          />
        </svg>
        {bulbs.map((color, idx) => (
          <span
            key={idx}
            className={`season-bulb ${color}`}
            style={{
              animationDelay: `${(idx * 0.27) % 2.4}s`,
              marginTop: `${idx % 2 === 0 ? 5 : 9}px`
            }}
          />
        ))}
      </div>

      {/* Subtle opulent gold corner flourishes */}
      {['tl', 'tr', 'bl', 'br'].map((pos) => (
        <svg key={pos} className={`season-corner ${pos}`} viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <path d="M4 4 H62 M4 4 V62" stroke="currentColor" strokeWidth="2" />
          <path d="M12 12 H46 M12 12 V46" stroke="currentColor" strokeWidth="1" opacity="0.65" />
          <path
            d={
              isXmas
                ? 'M18 18 L24 8 L28 18 L38 22 L28 26 L24 36 L20 26 L10 22 Z'
                : 'M20 4 L23 17 L36 20 L23 23 L20 36 L17 23 L4 20 L17 17 Z'
            }
            fill="currentColor"
          />
          <circle cx="58" cy="4" r="2.5" fill="currentColor" />
          <circle cx="4" cy="58" r="2.5" fill="currentColor" />
        </svg>
      ))}

      {/* Rich layered snow / champagne stardust */}
      <div className="season-particles" aria-hidden="true">
        {PARTICLES.map((p) => (
          <span
            key={p.id}
            className={cls}
            style={{
              left: `${p.left}%`,
              fontSize: `${p.size}px`,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              '--flake-sway': `${p.sway}px`,
              '--flake-opacity': p.opacity
            }}
          >
            {isXmas ? p.glyphXmas : p.glyphNY}
          </span>
        ))}
      </div>
    </>
  );
}

export function SeasonalLogoAccent({ season }) {
  if (season === 'christmas') {
    return (
      <svg className="season-santa-hat" viewBox="0 0 36 28" fill="none" aria-hidden="true">
        <path d="M4 21 C8 6, 20 2, 30 14 L26 21 Z" fill="#c4233d" stroke="#7c0e22" strokeWidth="1" />
        <rect x="2" y="19" width="27" height="6.5" rx="3.25" fill="#fffdf8" stroke="#e5c675" strokeWidth="1" />
        <circle cx="31" cy="14" r="4" fill="#fffdf8" stroke="#e5c675" strokeWidth="1" />
      </svg>
    );
  }
  if (season === 'newyear') {
    return (
      <svg className="season-newyear-crown" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 1.5L14.5 9.5L22.5 12L14.5 14.5L12 22.5L9.5 14.5L1.5 12L9.5 9.5L12 1.5Z" fill="#fae39f" />
      </svg>
    );
  }
  return null;
}

function getCountdownParts(targetMs) {
  const diff = Math.max(0, targetMs - Date.now());
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const mins = Math.floor((diff % 3_600_000) / 60_000);
  const secs = Math.floor((diff % 60_000) / 1000);
  return {
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    mins: String(mins).padStart(2, '0'),
    secs: String(secs).padStart(2, '0')
  };
}

export function SeasonalBanner({ season }) {
  const storageKey = `bdpharm_season_dismissed_v2_${season}`;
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
    <div
      className={`season-hero-banner ${season}`}
      role="status"
      aria-label={copy.title}
      data-testid={`seasonal-banner-${season}`}
    >
      <div className="season-hero-left">
        <div className="season-hero-emblem" aria-hidden="true">
          {season === 'christmas' ? (
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L14 6.5L12 5.8L10 6.5L12 2Z" fill="#fae39f" />
              <path d="M12 5L17 12H14.2L19 18H5L9.8 12H7L12 5Z" fill="#10b981" stroke="#fae39f" strokeWidth="1" strokeLinejoin="round" />
              <rect x="10.4" y="18" width="3.2" height="3.5" rx="0.6" fill="#c9a24b" />
              <circle cx="10.2" cy="11.4" r="1" fill="#e11d48" />
              <circle cx="13.8" cy="14.2" r="1" fill="#fae39f" />
              <circle cx="9.2" cy="15.8" r="0.95" fill="#e11d48" />
            </svg>
          ) : (
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <path d="M12 1.5L14.5 9L22 11.5L14.5 14L12 21.5L9.5 14L2 11.5L9.5 9L12 1.5Z" fill="#fae39f" />
              <circle cx="19" cy="4.5" r="1.5" fill="#fff8dc" />
              <circle cx="5" cy="18.5" r="1.2" fill="#e5c675" />
            </svg>
          )}
        </div>
        <div className="season-hero-copy">
          <span className="season-hero-eyebrow">{copy.badge}</span>
          <h2 className="season-hero-title">{copy.title}</h2>
          <span className="season-hero-sub">{copy.subtitle}</span>
        </div>
      </div>

      {season === 'christmas' && countdown && (
        <div className="season-countdown" aria-label="Countdown to New Year 2027">
          <div className="season-countdown-box">
            <span className="season-countdown-val">{countdown.days}</span>
            <span className="season-countdown-lbl">Days</span>
          </div>
          <div className="season-countdown-box">
            <span className="season-countdown-val">{countdown.hours}</span>
            <span className="season-countdown-lbl">Hrs</span>
          </div>
          <div className="season-countdown-box">
            <span className="season-countdown-val">{countdown.mins}</span>
            <span className="season-countdown-lbl">Min</span>
          </div>
          <div className="season-countdown-box">
            <span className="season-countdown-val">{countdown.secs}</span>
            <span className="season-countdown-lbl">Sec</span>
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
    </div>
  );
}
