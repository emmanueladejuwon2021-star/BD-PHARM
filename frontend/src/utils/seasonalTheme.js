/**
 * Automatic seasonal theme scheduler (Africa/Lagos, UTC+1).
 * - Before Jan 1, 2027 00:00 WAT  -> 'christmas'
 * - Jan 1, 2027 00:00 WAT .. Jan 10, 2027 23:59:59 WAT -> 'newyear'
 * - On/after Jan 11, 2027 00:00 WAT -> 'none'
 */
export const NEW_YEAR_START_MS = Date.UTC(2026, 11, 31, 23, 0, 0); // 2027-01-01T00:00:00+01:00
export const NEW_YEAR_END_MS = Date.UTC(2027, 0, 10, 23, 0, 0);    // 2027-01-11T00:00:00+01:00

export function getSeasonalTheme(now = new Date()) {
  const ts = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(ts)) return 'none';
  if (ts < NEW_YEAR_START_MS) return 'christmas';
  if (ts < NEW_YEAR_END_MS) return 'newyear';
  return 'none';
}

export function getNextSeasonChangeDelay(now = new Date()) {
  const ts = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(ts)) return null;
  if (ts < NEW_YEAR_START_MS) return NEW_YEAR_START_MS - ts;
  if (ts < NEW_YEAR_END_MS) return NEW_YEAR_END_MS - ts;
  return null;
}

export const SEASON_COPY = {
  christmas: {
    id: 'christmas',
    badge: 'Season’s Greetings',
    title: 'Merry Christmas, Pharmacy Family',
    subtitle: 'Wishing you a warm, restful holiday & a joyful season from BD-Pharm.'
  },
  newyear: {
    id: 'newyear',
    badge: '2027 Edition',
    title: 'Happy New Year 2027',
    subtitle: 'Here’s to clarity, excellence & breakthroughs across UNILAG Pharmacy.'
  }
};
