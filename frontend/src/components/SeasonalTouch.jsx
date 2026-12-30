import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { NEW_YEAR_START_MS, SEASON_COPY } from '../utils/seasonalTheme';

export function SeasonalBackdrop({ season }) {
  if (season !== 'christmas' && season !== 'newyear') return null;
  return <div className={`season-top-ribbon ${season}`} aria-hidden="true" />;
}

export function SeasonalLogoAccent() {
  return null;
}

function formatCompactCountdown(targetMs) {
  const diff = Math.max(0, targetMs - Date.now());
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const mins = Math.floor((diff % 3_600_000) / 60_000);
  if (days > 0) return `${days}d ${hours}h to 2027`;
  if (hours > 0) return `${hours}h ${mins}m to 2027`;
  const secs = Math.floor((diff % 60_000) / 1000);
  return `${mins}m ${String(secs).padStart(2, '0')}s to 2027`;
}

export function SeasonalBanner({ season }) {
  const storageKey = `bdpharm_season_dismissed_v3_${season}`;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });
  const [countdownText, setCountdownText] = useState(() =>
    season === 'christmas' ? formatCompactCountdown(NEW_YEAR_START_MS) : ''
  );

  useEffect(() => {
    if (season !== 'christmas') return undefined;
    setCountdownText(formatCompactCountdown(NEW_YEAR_START_MS));
    const timer = window.setInterval(() => {
      setCountdownText(formatCompactCountdown(NEW_YEAR_START_MS));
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
      className={`season-banner ${season}`}
      role="status"
      aria-label={copy.title}
      data-testid={`seasonal-banner-${season}`}
    >
      <div className="season-banner-left">
        <span className="season-dot" aria-hidden="true" />
        <div className="season-banner-copy">
          <strong className="season-banner-title">{copy.title}</strong>
          <span className="season-banner-sub">{copy.subtitle}</span>
        </div>
      </div>

      <div className="season-banner-right">
        {season === 'christmas' && countdownText && (
          <span className="season-countdown-pill" aria-label="Countdown to New Year 2027">
            {countdownText}
          </span>
        )}
        <button
          type="button"
          className="season-banner-close"
          onClick={handleDismiss}
          aria-label="Dismiss seasonal greeting"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
